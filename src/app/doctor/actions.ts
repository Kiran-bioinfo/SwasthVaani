"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { patientCode, visitCode } from "@/lib/codes";
import { detectRedFlags } from "@/lib/redflags";
import { extractClinicalFacts, fallbackKannadaToEnglish } from "@/lib/extractor";
import { isValidUuid, resolveSafeAudioRelativePath } from "@/lib/audio-path";
import {
  buildPostSendAmendment,
  canEditCarePlan,
  canSendCarePlan,
  isValidInboxStatus,
  isValidInboxTransition,
} from "@/lib/invariants";

const ALLOWED_SEGMENT_KINDS = new Set([
  "complaint",
  "answer",
  "followup",
  "advice",
  "confirmation",
]);

function isUniqueViolation(err: unknown, hint?: string): boolean {
  const e = err as { code?: string; constraint?: string; message?: string } | null;
  if (!e || e.code !== "23505") return false;
  if (!hint) return true;
  return e.constraint === hint || String(e.message || "").includes(hint);
}

export async function createVisit(formData: FormData) {
  const doctor = await requireStaff("doctor");
  if (!doctor.clinic_id) {
    redirect("/doctor?error=" + encodeURIComponent("Doctor account is not linked to a clinic."));
  }
  const clinicId = doctor.clinic_id;
  const db = await getDb();

  const patientId = String(formData.get("patient_id") || "").trim();
  const newName = String(formData.get("new_name") || "").trim();
  const newPhone = String(formData.get("new_phone") || "").trim();
  const digits = newPhone.replace(/\D/g, "");
  const consentRecording = formData.get("consent_recording") === "on";
  const consentMessaging = formData.get("consent_messaging") === "on";

  if (!consentRecording) {
    redirect("/doctor?error=" + encodeURIComponent("Recording consent must be recorded before the visit starts."));
  }

  if (patientId && !isValidUuid(patientId)) {
    redirect("/doctor?error=" + encodeURIComponent("Invalid patient selection."));
  }

  if (!patientId && (!newName || digits.length !== 10)) {
    redirect("/doctor?error=" + encodeURIComponent("Enter a name and a 10 digit mobile number."));
  }

  const outcome = await db.tx<
    { ok: true; visitId: string; visitCode: string } | { ok: false; error: string }
  >(async (tx) => {
    let patient = patientId;

    if (patient) {
      const [existingPatient] = await tx.query<{ id: string }>(
        `select id from patients where id = $1 and clinic_id = $2`,
        [patient, clinicId],
      );
      if (!existingPatient) {
        return { ok: false, error: "Selected patient does not belong to this clinic." };
      }
    } else {
      const [dup] = await tx.query<{ id: string }>(
        `select id from patients where clinic_id = $1 and phone = $2`,
        [clinicId, digits],
      );
      if (dup) {
        return {
          ok: false,
          error: "A patient with that mobile number is already registered at this clinic. Select them under Existing patient.",
        };
      }

      for (let attempt = 0; attempt < 5; attempt++) {
        await tx.exec("savepoint sp_patient");
        try {
          const [row] = await tx.query<{ id: string }>(
            `insert into patients (code, clinic_id, full_name, phone, created_by)
             values ($1,$2,$3,$4,$5) returning id`,
            [patientCode(), clinicId, newName, digits, doctor.id],
          );
          await tx.exec("release savepoint sp_patient");
          patient = row.id;
          break;
        } catch (err) {
          await tx.exec("rollback to savepoint sp_patient");
          if (isUniqueViolation(err, "patients_clinic_id_phone_key")) {
            return {
              ok: false,
              error: "A patient with that mobile number is already registered at this clinic. Select them under Existing patient.",
            };
          }
          if (isUniqueViolation(err, "patients_code_key") && attempt < 4) continue;
          throw err;
        }
      }

      if (!patient) {
        return { ok: false, error: "Could not allocate a patient code. Please try again." };
      }

      await tx.query(
        `insert into consents (patient_id, consent_type, granted, method, recorded_by)
         values ($1,'recording',true,'verbal_witnessed',$2)`,
        [patient, doctor.id],
      );
      await tx.query(
        `insert into consents (patient_id, consent_type, granted, method, recorded_by)
         values ($1,'storage',true,'verbal_witnessed',$2)`,
        [patient, doctor.id],
      );
      await tx.query(
        `insert into consents (patient_id, consent_type, granted, method, recorded_by)
         values ($1,'messaging',$2,'verbal_witnessed',$3)`,
        [patient, consentMessaging, doctor.id],
      );
    }

    let visit: { id: string; code: string } | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      await tx.exec("savepoint sp_visit");
      try {
        const [inserted] = await tx.query<{ id: string; code: string }>(
          `insert into visits (code, clinic_id, patient_id, doctor_id, status)
           values ($1,$2,$3,$4,'recording') returning id, code`,
          [visitCode(), clinicId, patient, doctor.id],
        );
        await tx.exec("release savepoint sp_visit");
        visit = inserted;
        break;
      } catch (err) {
        await tx.exec("rollback to savepoint sp_visit");
        if (isUniqueViolation(err, "visits_code_key") && attempt < 4) continue;
        throw err;
      }
    }

    if (!visit) {
      return { ok: false, error: "Could not allocate a visit code. Please try again." };
    }

    await tx.query(
      `insert into audit_log (actor_id, actor_role, clinic_id, action, entity, entity_id)
       values ($1,$2,$3,'visit.created','visit',$4)`,
      [doctor.id, doctor.role, clinicId, visit.id],
    );

    return { ok: true, visitId: visit.id, visitCode: visit.code };
  });

  if (!outcome.ok) {
    redirect("/doctor?error=" + encodeURIComponent(outcome.error));
  }
  redirect(`/doctor/visit/${outcome.visitCode}`);
}

async function translateViaSidecar(text: string, source: "kn" | "en", target: "kn" | "en"): Promise<string> {
  const asrUrl = process.env.WHISPER_URL?.trim();
  if (!asrUrl || !text.trim()) return "";
  try {
    const res = await fetch(`${asrUrl.replace(/\/$/, "")}/translate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: text.trim(), source, target }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return "";
    const data = (await res.json()) as { text?: string };
    return (data.text || "").trim();
  } catch {
    return "";
  }
}

const EN_TO_KN_FOLLOWUP_GLOSS: { re: RegExp; kn: string }[] = [
  { re: /vomit|nausea/i, kn: "ವಾಂತಿ ಅಥವಾ ವಾಕರಿಕೆ ಇದೆಯಾ?" },
  { re: /fever|temperature/i, kn: "ಜ್ವರ ಇದೆಯಾ?" },
  { re: /loose\s*(?:stool|motion)|diarrh/i, kn: "ಭೇದಿ ಆಗುತ್ತಿದೆಯಾ?" },
  { re: /medicine|tablet|taking/i, kn: "ನೀವು ಈಗ ಯಾವ ಔಷಧಿ ತಗೊಳ್ತಿದ್ದೀರಾ?" },
  { re: /allerg/i, kn: "ಯಾವುದಾದರೂ ಔಷಧಿ ಅಲರ್ಜಿ ಇದೆಯಾ?" },
  { re: /how\s+many\s+days|how\s+long|since\s+when/i, kn: "ಎಷ್ಟು ದಿನಗಳಿಂದ ಈ ತೊಂದರೆ ಇದೆ?" },
  { re: /blood/i, kn: "ರಕ್ತ ಕಾಣಿಸಿಕೊಂಡಿದೆಯಾ?" },
  { re: /chest\s*pain|breath/i, kn: "ಎದೆ ನೋವು ಅಥವಾ ಉಸಿರಾಟದ ತೊಂದರೆ ಇದೆಯಾ?" },
];

function fallbackEnglishToKannadaQuestion(en: string): string {
  for (const item of EN_TO_KN_FOLLOWUP_GLOSS) {
    if (item.re.test(en)) return item.kn;
  }
  return `ವೈದ್ಯರ ಪ್ರಶ್ನೆ: ${en.trim()}`;
}

export async function addSegment(
  visitId: string,
  input: { kn: string; en: string; kind: string; audioPath?: string | null },
) {
  const doctor = await requireStaff("doctor");
  if (!isValidUuid(visitId)) throw new Error("Invalid visit");
  if (!ALLOWED_SEGMENT_KINDS.has(input.kind)) throw new Error("Invalid segment kind");

  const knClean = (input.kn || "").trim();
  if (!knClean) throw new Error("Transcript text is required");

  let effectiveEn = (input.en || "").trim();
  if (!effectiveEn) {
    effectiveEn = await translateViaSidecar(knClean, "kn", "en");
  }
  if (!effectiveEn) {
    effectiveEn = fallbackKannadaToEnglish(knClean);
  }

  let verifiedAudioPath: string | null = null;
  if (input.audioPath) {
    const safe = resolveSafeAudioRelativePath(input.audioPath);
    if (!safe || safe.visitId.toLowerCase() !== visitId.toLowerCase()) {
      throw new Error("Invalid audio path");
    }
    verifiedAudioPath = safe.relativePath;
  }

  const db = await getDb();
  const result = await db.tx(async (tx) => {
    const [own] = await tx.query<{ id: string }>(
      `select id from visits where id = $1 and doctor_id = $2`,
      [visitId, doctor.id],
    );
    if (!own) throw new Error("Not your visit");

    const [utterance] = await tx.query<{ id: string; seq: number }>(
      `insert into utterances (visit_id, speaker, kind, seq, transcript_original, transcript_en, audio_path)
       select $1, 'patient', $2, coalesce(max(seq), 0) + 1, $3, $4, $5
       from utterances where visit_id = $1
       returning id, seq`,
      [visitId, input.kind, knClean, effectiveEn || null, verifiedAudioPath],
    );

    const existingFacts = await tx.query<{ label: string; value: string | null }>(
      `select label, value from facts
       where visit_id = $1 and amended_at is null and not is_red_flag`,
      [visitId],
    );
    const existingKeys = new Set(
      existingFacts.map((f) => `${f.label.toLowerCase()}::${(f.value || "").trim().toLowerCase()}`),
    );

    const extracted = extractClinicalFacts(knClean, effectiveEn, input.kind);
    let insertedFacts = 0;
    for (const fact of extracted) {
      const key = `${fact.label.toLowerCase()}::${fact.value.trim().toLowerCase()}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      await tx.query(
        `insert into facts (visit_id, utterance_id, label, value, normalized_value, source, confidence, is_red_flag)
         values ($1,$2,$3,$4,$5,$6,$7,false)`,
        [
          visitId,
          utterance.id,
          fact.label,
          fact.value,
          fact.normalizedValue,
          fact.source,
          fact.confidence,
        ],
      );
      insertedFacts++;
    }

    const existingFlags = await tx.query<{ red_flag_rule: string | null }>(
      `select red_flag_rule from facts
       where visit_id = $1 and is_red_flag = true and amended_at is null and resolved_at is null`,
      [visitId],
    );
    const openFlagRules = new Set(existingFlags.map((f) => f.red_flag_rule).filter(Boolean));

    const flags = detectRedFlags(knClean, effectiveEn);
    let insertedFlags = 0;
    for (const flag of flags) {
      if (openFlagRules.has(flag.rule)) continue;
      openFlagRules.add(flag.rule);
      await tx.query(
        `insert into facts (visit_id, utterance_id, label, value, source, is_red_flag, red_flag_rule)
         values ($1,$2,'red_flag',$3,'inferred',true,$4)`,
        [visitId, utterance.id, flag.label, flag.rule],
      );
      insertedFlags++;
    }

    const complaintValue =
      extracted.find((f) => f.label === "complaint")?.value ||
      (input.kind === "complaint" ? (effectiveEn || knClean).slice(0, 120) : null);

    await tx.query(
      `update visits
       set chief_complaint = coalesce(chief_complaint, $2),
           status = case when status in ('draft', 'recording') then 'review'::visit_status else status end
       where id = $1`,
      [visitId, complaintValue],
    );

    return {
      seq: utterance.seq,
      extractedCount: insertedFacts,
      redFlagCount: insertedFlags,
      en: effectiveEn,
    };
  });

  revalidatePath(`/doctor/visit/${visitId}`);
  return result;
}

export async function deleteSegment(utteranceId: string, visitId: string) {
  const doctor = await requireStaff("doctor");
  if (!isValidUuid(utteranceId) || !isValidUuid(visitId)) throw new Error("Invalid identifier");

  const db = await getDb();
  await db.tx(async (tx) => {
    const [visit] = await tx.query<{ status: string }>(
      `select status from visits where id = $1 and doctor_id = $2`,
      [visitId, doctor.id],
    );
    if (!visit) throw new Error("Not your visit");
    if (!canEditCarePlan(visit.status)) {
      throw new Error("Segments cannot be deleted after the visit is sent");
    }

    await tx.query(
      `delete from facts where visit_id = $1 and utterance_id = $2 and not is_red_flag`,
      [visitId, utteranceId],
    );
    await tx.query(
      `delete from utterances where id = $1 and visit_id = $2`,
      [utteranceId, visitId],
    );
  });

  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function updateFact(factId: string, visitId: string, value: string) {
  const doctor = await requireStaff("doctor");
  if (!isValidUuid(factId) || !isValidUuid(visitId)) throw new Error("Invalid identifier");
  if (!value.trim()) return;

  const db = await getDb();
  await db.tx(async (tx) => {
    const [visit] = await tx.query<{ status: string; clinic_id: string }>(
      `select status, clinic_id from visits where id = $1 and doctor_id = $2`,
      [visitId, doctor.id],
    );
    if (!visit) throw new Error("Not your visit");

    const [original] = await tx.query<{
      id: string;
      visit_id: string;
      label: string;
      source: string;
      utterance_id: string | null;
      is_red_flag: boolean;
      amended_at: string | null;
    }>(
      `select id, visit_id, label, source, utterance_id, is_red_flag, amended_at::text
       from facts where id = $1 and visit_id = $2 and amended_at is null`,
      [factId, visitId],
    );
    if (!original) throw new Error("Fact not found");
    if (original.is_red_flag) throw new Error("Red flag facts cannot be edited");

    if (visit.status === "sent") {
      const amendment = buildPostSendAmendment(original, value, doctor.id);
      await tx.query(
        `insert into facts (visit_id, utterance_id, label, value, source, doctor_edited, amended_of, amended_at)
         values ($1,$2,$3,$4,$5,true,$6,null)`,
        [
          amendment.replacement.visit_id,
          amendment.replacement.utterance_id,
          amendment.replacement.label,
          amendment.replacement.value,
          amendment.replacement.source,
          amendment.replacement.amended_of,
        ],
      );
      await tx.query(
        `update facts set amended_at = now(), amended_by = $1, amendment_reason = $2
         where id = $3 and visit_id = $4 and amended_at is null`,
        [amendment.originalUpdate.amended_by, amendment.originalUpdate.amendment_reason, factId, visitId],
      );
      await tx.query(
        `insert into audit_log (actor_id, actor_role, clinic_id, action, entity, entity_id, meta)
         values ($1,$2,$3,'fact.amended','fact',$4,$5::jsonb)`,
        [doctor.id, doctor.role, visit.clinic_id, factId, JSON.stringify({ new_value: amendment.replacement.value })],
      );
    } else {
      await tx.query(
        `update facts set value = $1, doctor_edited = true
         where id = $2 and visit_id = $3 and amended_at is null and not is_red_flag`,
        [value.trim(), factId, visitId],
      );
    }
  });

  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function deleteFact(factId: string, visitId: string) {
  const doctor = await requireStaff("doctor");
  if (!isValidUuid(factId) || !isValidUuid(visitId)) throw new Error("Invalid identifier");

  const db = await getDb();
  await db.tx(async (tx) => {
    const [visit] = await tx.query<{ status: string; clinic_id: string }>(
      `select status, clinic_id from visits where id = $1 and doctor_id = $2`,
      [visitId, doctor.id],
    );
    if (!visit) throw new Error("Not your visit");

    const [fact] = await tx.query<{ id: string; is_red_flag: boolean }>(
      `select id, is_red_flag from facts where id = $1 and visit_id = $2 and amended_at is null`,
      [factId, visitId],
    );
    if (!fact) return;
    if (fact.is_red_flag) throw new Error("Red flag facts cannot be deleted");

    if (visit.status === "sent") {
      await tx.query(
        `update facts set amended_at = now(), amended_by = $1, amendment_reason = 'deleted after send'
         where id = $2 and visit_id = $3 and amended_at is null`,
        [doctor.id, factId, visitId],
      );
      await tx.query(
        `insert into audit_log (actor_id, actor_role, clinic_id, action, entity, entity_id)
         values ($1,$2,$3,'fact.amended','fact',$4)`,
        [doctor.id, doctor.role, visit.clinic_id, factId],
      );
    } else {
      await tx.query(
        `delete from facts where id = $1 and visit_id = $2 and amended_at is null and not is_red_flag`,
        [factId, visitId],
      );
    }
  });

  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function acknowledgeRedFlag(factId: string, visitId: string) {
  const doctor = await requireStaff("doctor");
  if (!isValidUuid(factId) || !isValidUuid(visitId)) throw new Error("Invalid identifier");

  const db = await getDb();
  await db.tx(async (tx) => {
    const [visit] = await tx.query<{ id: string; clinic_id: string }>(
      `select id, clinic_id from visits where id = $1 and doctor_id = $2`,
      [visitId, doctor.id],
    );
    if (!visit) throw new Error("Not your visit");

    const updated = await tx.query<{ id: string }>(
      `update facts set acknowledged_at = now(), acknowledged_by = $1
       where id = $2 and visit_id = $3 and is_red_flag = true and amended_at is null and acknowledged_at is null
       returning id`,
      [doctor.id, factId, visitId],
    );
    if (updated.length > 0) {
      await tx.query(
        `insert into audit_log (actor_id, actor_role, clinic_id, action, entity, entity_id)
         values ($1,$2,$3,'red_flag.acknowledged','fact',$4)`,
        [doctor.id, doctor.role, visit.clinic_id, factId],
      );
    }
  });

  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function resolveRedFlag(factId: string, visitId: string) {
  const doctor = await requireStaff("doctor");
  if (!isValidUuid(factId) || !isValidUuid(visitId)) throw new Error("Invalid identifier");

  const db = await getDb();
  await db.tx(async (tx) => {
    const [visit] = await tx.query<{ id: string; clinic_id: string }>(
      `select id, clinic_id from visits where id = $1 and doctor_id = $2`,
      [visitId, doctor.id],
    );
    if (!visit) throw new Error("Not your visit");

    const updated = await tx.query<{ id: string }>(
      `update facts set resolved_at = now()
       where id = $1 and visit_id = $2 and is_red_flag = true and amended_at is null
         and acknowledged_at is not null and resolved_at is null
       returning id`,
      [factId, visitId],
    );
    if (updated.length > 0) {
      await tx.query(
        `insert into audit_log (actor_id, actor_role, clinic_id, action, entity, entity_id)
         values ($1,$2,$3,'red_flag.resolved','fact',$4)`,
        [doctor.id, doctor.role, visit.clinic_id, factId],
      );
    }
  });

  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function addFact(visitId: string, label: string, value: string) {
  const doctor = await requireStaff("doctor");
  if (!isValidUuid(visitId)) throw new Error("Invalid visit");
  const db = await getDb();
  const [own] = await db.query<{ id: string }>(
    `select id from visits where id = $1 and doctor_id = $2`,
    [visitId, doctor.id],
  );
  if (!own) throw new Error("Not your visit");
  if (!label.trim() || !value.trim()) return;
  await db.query(
    `insert into facts (visit_id, label, value, source, doctor_edited)
     values ($1,$2,$3,'doctor',true)`,
    [visitId, label.trim(), value.trim()],
  );
  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function askQuestion(visitId: string, kn: string, en: string) {
  const doctor = await requireStaff("doctor");
  if (!isValidUuid(visitId)) throw new Error("Invalid visit");
  const enTrim = (en || "").trim();
  let knTrim = (kn || "").trim();
  if (!knTrim && !enTrim) return;

  if (!knTrim && enTrim) {
    knTrim = await translateViaSidecar(enTrim, "en", "kn");
    if (!knTrim) {
      knTrim = fallbackEnglishToKannadaQuestion(enTrim);
    }
  }

  const db = await getDb();
  const [own] = await db.query<{ id: string }>(
    `select id from visits where id = $1 and doctor_id = $2`,
    [visitId, doctor.id],
  );
  if (!own) throw new Error("Not your visit");

  await db.query(
    `insert into followup_questions (visit_id, seq, question_kn, question_en)
     select $1, coalesce(max(seq), 0) + 1, $2, $3
     from followup_questions where visit_id = $1`,
    [visitId, knTrim, enTrim || null],
  );
  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function answerQuestion(questionId: string, visitId: string, answerYesNo: boolean) {
  const doctor = await requireStaff("doctor");
  if (!isValidUuid(questionId) || !isValidUuid(visitId)) throw new Error("Invalid identifier");
  const db = await getDb();

  await db.tx(async (tx) => {
    const [own] = await tx.query<{ id: string }>(
      `select id from visits where id = $1 and doctor_id = $2`,
      [visitId, doctor.id],
    );
    if (!own) throw new Error("Not your visit");

    const [q] = await tx.query<{ id: string; question_en: string | null; question_kn: string }>(
      `update followup_questions
       set answer_yes_no = $1
       where id = $2 and visit_id = $3
       returning id, question_en, question_kn`,
      [answerYesNo, questionId, visitId],
    );
    if (!q) return;

    const label = "followup_answer";
    const promptText = (q.question_en || q.question_kn).replace(/\?+$/, "").trim();
    const val = `${promptText}: ${answerYesNo ? "yes" : "no"}`;
    await tx.query(
      `insert into facts (visit_id, label, value, normalized_value, source, confidence, is_red_flag)
       values ($1,$2,$3,$4,'patient',0.95,false)`,
      [visitId, label, val, answerYesNo ? "yes" : "no"],
    );
  });

  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function savePlan(
  visitId: string,
  plan: {
    adviceEn: string;
    adviceKn: string;
    warningKn: string;
    recheckDays: number;
    medicines?: { name: string; dose: string; times: string[]; days: number; pictogram?: string }[];
  },
) {
  const doctor = await requireStaff("doctor");
  if (!isValidUuid(visitId)) throw new Error("Invalid visit");
  const db = await getDb();

  await db.tx(async (tx) => {
    const [own] = await tx.query<{ id: string; status: string }>(
      `select id, status from visits where id = $1 and doctor_id = $2`,
      [visitId, doctor.id],
    );
    if (!own) throw new Error("Not your visit");
    if (!canEditCarePlan(own.status)) {
      throw new Error("Care plan cannot be edited after the visit is sent");
    }

    const recheck =
      Number.isFinite(plan.recheckDays) && plan.recheckDays > 0 ? Math.trunc(plan.recheckDays) : null;
    const medicinesJson = JSON.stringify(Array.isArray(plan.medicines) ? plan.medicines : []);
    await tx.query(
      `insert into care_plans (visit_id, advice_en, advice_kn, warning_signs_kn, medicines, recheck_days, recheck_on)
       values ($1,$2,$3,$4,$5::jsonb,$6, case when $6::int is null then null else current_date + $6::int end)
       on conflict (visit_id) do update set
         advice_en = excluded.advice_en,
         advice_kn = excluded.advice_kn,
         warning_signs_kn = excluded.warning_signs_kn,
         medicines = excluded.medicines,
         recheck_days = excluded.recheck_days,
         recheck_on = excluded.recheck_on,
         confirmed_by_patient = false,
         confirmed_at = null`,
      [visitId, plan.adviceEn, plan.adviceKn, plan.warningKn, medicinesJson, recheck],
    );
    await tx.query(
      `update visits set status = 'awaiting_confirm' where id = $1 and status <> 'sent'`,
      [visitId],
    );
  });

  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function confirmPlan(visitId: string) {
  const doctor = await requireStaff("doctor");
  if (!isValidUuid(visitId)) throw new Error("Invalid visit");
  const db = await getDb();

  const updated = await db.query<{ visit_id: string }>(
    `update care_plans set confirmed_by_patient = true, confirmed_at = now()
     where visit_id = $1
       and exists (select 1 from visits v where v.id = $1 and v.doctor_id = $2)
     returning visit_id`,
    [visitId, doctor.id],
  );
  if (updated.length === 0) throw new Error("Not your visit or plan not saved");

  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function approveAndSend(visitId: string) {
  const doctor = await requireStaff("doctor");
  if (!isValidUuid(visitId)) throw new Error("Invalid visit");
  const db = await getDb();

  const result = await db.tx(async (tx) => {
    const [visit] = await tx.query<{ id: string; code: string; patient_id: string; status: string }>(
      `select id, code, patient_id, status from visits where id = $1 and doctor_id = $2`,
      [visitId, doctor.id],
    );
    if (!visit) throw new Error("Not your visit");

    const [plan] = await tx.query<{ confirmed_by_patient: boolean; advice_kn: string | null }>(
      `select confirmed_by_patient, advice_kn from care_plans where visit_id = $1`,
      [visitId],
    );
    if (!canSendCarePlan(plan)) return { sent: false as const, visitCode: visit.code };

    // SAFETY: Block send if any red flag is unacknowledged
    const [openFlags] = await tx.query<{ count: string }>(
      `select count(*) as count from facts where visit_id = $1 and is_red_flag = true and amended_at is null and acknowledged_at is null`,
      [visitId],
    );
    const openFlagCount = parseInt(openFlags?.count || "0", 10);
    if (openFlagCount > 0) return { sent: false as const, reason: "Unacknowledged red flags present", visitCode: visit.code };

    const updated = await tx.query<{ id: string }>(
      `update visits set status = 'sent', approved_at = now(), sent_at = now()
     where id = $1 and doctor_id = $2 and status <> 'sent'
     returning id`,
      [visitId, doctor.id],
    );
    if (updated.length === 0) return { sent: false as const, visitCode: visit.code };

    await tx.query(
      `insert into deliveries (visit_id, channel, status, text_kn, sent_at)
       values ($1,'telegram','sent',$2, now())`,
      [visitId, plan.advice_kn],
    );

    await tx.query(
      `insert into reminders (visit_id, due_on, message_kn)
       select $1, current_date + coalesce(recheck_days, 3),
              'ನಮಸ್ಕಾರ, ನಿಮ್ಮ ಮುಂದಿನ ಭೇಟಿ ಜ್ಞಾಪಕಕ್ಕೆ ಇದು ಒಂದು ಸಂದೇಶ.'
       from care_plans where visit_id = $1`,
      [visitId],
    );

    await tx.query(
      `insert into audit_log (actor_id, actor_role, clinic_id, action, entity, entity_id)
       values ($1,$2,$3,'visit.sent','visit',$4)`,
      [doctor.id, doctor.role, doctor.clinic_id, visitId],
    );

    return { sent: true as const, visitCode: visit.code };
  });

  const routeId = result.visitCode || visitId;
  revalidatePath(`/doctor/visit/${routeId}`);
  if (result.sent) {
    redirect(`/doctor/visit/${routeId}?sent=1`);
  }
  revalidatePath("/doctor");
  return result;
}

export async function updateInboxStatus(formData: FormData) {
  const doctor = await requireStaff("doctor");
  if (!doctor.clinic_id) throw new Error("Doctor account is not linked to a clinic");

  const messageId = String(formData.get("message_id") || "").trim();
  const nextStatus = String(formData.get("status") || "").trim();
  if (!isValidUuid(messageId) || !isValidInboxStatus(nextStatus)) {
    throw new Error("Invalid inbox status update");
  }

  const db = await getDb();
  await db.tx(async (tx) => {
    const [existing] = await tx.query<{ status: string }>(
      `select status from inbound_messages where id = $1 and clinic_id = $2 for update`,
      [messageId, doctor.clinic_id],
    );
    if (!existing || !isValidInboxTransition(existing.status, nextStatus)) {
      return;
    }

    const updated = await tx.query<{ id: string }>(
      `update inbound_messages set status = $1, handled_by = $2
       where id = $3 and clinic_id = $4 and status = $5
       returning id`,
      [nextStatus, doctor.id, messageId, doctor.clinic_id, existing.status],
    );
    if (updated.length > 0) {
      await tx.query(
        `insert into audit_log (actor_id, actor_role, clinic_id, action, entity, entity_id)
         values ($1,$2,$3,$4,'inbound_message',$5)`,
        [doctor.id, doctor.role, doctor.clinic_id, `inbound_message.${nextStatus}`, messageId],
      );
    }
  });

  revalidatePath("/doctor/inbox");
}
