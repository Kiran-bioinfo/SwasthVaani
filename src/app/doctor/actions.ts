"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { patientCode, visitCode } from "@/lib/codes";
import { detectRedFlags } from "@/lib/redflags";

export async function createVisit(formData: FormData) {
  const doctor = await requireStaff("doctor");
  const db = await getDb();

  const patientId = String(formData.get("patient_id") || "");
  const newName = String(formData.get("new_name") || "").trim();
  const newPhone = String(formData.get("new_phone") || "").trim();
  const consent = formData.get("consent") === "on";

  if (!consent) {
    redirect("/doctor?error=" + encodeURIComponent("Consent must be recorded before the visit starts."));
  }

  let patient = patientId;

  if (!patient) {
    if (!newName || newPhone.replace(/\D/g, "").length !== 10) {
      redirect("/doctor?error=" + encodeURIComponent("Enter a name and a 10 digit mobile number."));
    }
    const [row] = await db.query<{ id: string }>(
      `insert into patients (code, clinic_id, full_name, phone, created_by)
       values ($1,$2,$3,$4,$5) returning id`,
      [patientCode(), doctor.clinic_id, newName, newPhone, doctor.id],
    );
    patient = row.id;
    for (const kind of ["recording", "storage", "messaging"]) {
      await db.query(
        `insert into consents (patient_id, consent_type, granted, method, recorded_by)
         values ($1,$2,true,'verbal_witnessed',$3)`,
        [patient, kind, doctor.id],
      );
    }
  }

  const [count] = await db.query<{ n: number }>(
    `select count(*)::int as n from visits where clinic_id = $1`,
    [doctor.clinic_id],
  );

  const [visit] = await db.query<{ id: string; code: string }>(
    `insert into visits (code, clinic_id, patient_id, doctor_id, status)
     values ($1,$2,$3,$4,'recording') returning id, code`,
    [visitCode(count.n + 1), doctor.clinic_id, patient, doctor.id],
  );

  await db.query(
    `insert into audit_log (actor_id, actor_role, clinic_id, action, entity, entity_id)
     values ($1,$2,$3,'visit.created','visit',$4)`,
    [doctor.id, doctor.role, doctor.clinic_id, visit.id],
  );

  redirect(`/doctor/visit/${visit.id}`);
}

export async function addSegment(
  visitId: string,
  input: { kn: string; en: string; kind: string; audioPath?: string | null; confidence?: number },
) {
  const doctor = await requireStaff("doctor");
  const db = await getDb();

  const [own] = await db.query<{ id: string }>(
    `select id from visits where id = $1 and doctor_id = $2`,
    [visitId, doctor.id],
  );
  if (!own) throw new Error("Not your visit");

  const [seqRow] = await db.query<{ n: number }>(
    `select coalesce(max(seq),0)::int as n from utterances where visit_id = $1`,
    [visitId],
  );

  await db.query(
    `insert into utterances (visit_id, speaker, kind, seq, transcript_original, transcript_en, confidence, audio_path)
     values ($1,'patient',$2,$3,$4,$5,$6,$7)`,
    [visitId, input.kind, seqRow.n + 1, input.kn, input.en, input.confidence ?? 0.9, input.audioPath ?? null],
  );

  const flags = detectRedFlags(input.kn, input.en);
  for (const flag of flags) {
    await db.query(
      `insert into facts (visit_id, label, value, source, confidence, is_red_flag, red_flag_rule)
       values ($1,'red_flag',$2,'inferred',1,true,$3)`,
      [visitId, flag.label, flag.rule],
    );
  }

  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function updateFact(factId: string, visitId: string, value: string) {
  const doctor = await requireStaff("doctor");
  const db = await getDb();
  await db.query(
    `update facts set value = $1, doctor_edited = true
     where id = $2 and visit_id in (select id from visits where doctor_id = $3)`,
    [value, factId, doctor.id],
  );
  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function deleteFact(factId: string, visitId: string) {
  const doctor = await requireStaff("doctor");
  const db = await getDb();
  await db.query(
    `delete from facts
     where id = $1 and visit_id in (select id from visits where doctor_id = $2)`,
    [factId, doctor.id],
  );
  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function addFact(visitId: string, label: string, value: string) {
  const doctor = await requireStaff("doctor");
  const db = await getDb();
  const [own] = await db.query<{ id: string }>(
    `select id from visits where id = $1 and doctor_id = $2`,
    [visitId, doctor.id],
  );
  if (!own) throw new Error("Not your visit");
  if (!label.trim() || !value.trim()) return;
  await db.query(
    `insert into facts (visit_id, label, value, source, confidence, doctor_edited)
     values ($1,$2,$3,'doctor',1,true)`,
    [visitId, label.trim(), value.trim()],
  );
  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function askQuestion(visitId: string, kn: string, en: string) {
  const doctor = await requireStaff("doctor");
  const db = await getDb();
  const [seqRow] = await db.query<{ n: number }>(
    `select coalesce(max(seq),0)::int as n from followup_questions where visit_id = $1`,
    [visitId],
  );
  await db.query(
    `insert into followup_questions (visit_id, seq, question_kn, question_en)
     values ($1,$2,$3,$4)`,
    [visitId, seqRow.n + 1, kn, en],
  );
  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function savePlan(
  visitId: string,
  plan: { adviceEn: string; adviceKn: string; warningKn: string; recheckDays: number },
) {
  const doctor = await requireStaff("doctor");
  const db = await getDb();

  const [own] = await db.query<{ id: string }>(
    `select id from visits where id = $1 and doctor_id = $2`,
    [visitId, doctor.id],
  );
  if (!own) throw new Error("Not your visit");

  const recheck = plan.recheckDays > 0 ? plan.recheckDays : null;
  await db.query(
    `insert into care_plans (visit_id, advice_en, advice_kn, warning_signs_kn, recheck_days, recheck_on)
     values ($1,$2,$3,$4,$5, case when $5::int is null then null else current_date + $5::int end)
     on conflict (visit_id) do update set
       advice_en = excluded.advice_en,
       advice_kn = excluded.advice_kn,
       warning_signs_kn = excluded.warning_signs_kn,
       recheck_days = excluded.recheck_days,
       recheck_on = excluded.recheck_on`,
    [visitId, plan.adviceEn, plan.adviceKn, plan.warningKn, recheck],
  );
  await db.query(`update visits set status = 'awaiting_confirm' where id = $1`, [visitId]);
  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function confirmPlan(visitId: string) {
  await requireStaff("doctor");
  const db = await getDb();
  await db.query(
    `update care_plans set confirmed_by_patient = true, confirmed_at = now() where visit_id = $1`,
    [visitId],
  );
  revalidatePath(`/doctor/visit/${visitId}`);
}

export async function approveAndSend(visitId: string) {
  const doctor = await requireStaff("doctor");
  const db = await getDb();

  const [visit] = await db.query<{ id: string; code: string; patient_id: string; status: string }>(
    `select id, code, patient_id, status from visits where id = $1 and doctor_id = $2`,
    [visitId, doctor.id],
  );
  if (!visit) throw new Error("Not your visit");

  const [plan] = await db.query<{ confirmed_by_patient: boolean; advice_kn: string | null }>(
    `select confirmed_by_patient, advice_kn from care_plans where visit_id = $1`,
    [visitId],
  );
  if (!plan?.confirmed_by_patient) return;

  await db.query(
    `update visits set status = 'sent', approved_at = now(), sent_at = now() where id = $1`,
    [visitId],
  );

  await db.query(
    `insert into deliveries (visit_id, channel, status, text_kn, sent_at)
     values ($1,'telegram','sent',$2, now())`,
    [visitId, plan.advice_kn],
  );

  await db.query(
    `insert into reminders (visit_id, due_on, message_kn)
     select $1, current_date + coalesce(recheck_days, 3),
            'ನಮಸ್ಕಾರ, ನಿಮ್ಮ ಮುಂದಿನ ಭೇಟಿ ಜ್ಞಾಪಕಕ್ಕೆ ಇದು ಒಂದು ಸಂದೇಶ.'
     from care_plans where visit_id = $1`,
    [visitId],
  );

  await db.query(
    `insert into audit_log (actor_id, actor_role, clinic_id, action, entity, entity_id)
     values ($1,$2,$3,'visit.sent','visit',$4)`,
    [doctor.id, doctor.role, doctor.clinic_id, visitId],
  );

  revalidatePath(`/doctor/visit/${visitId}`);
  redirect(`/doctor/visit/${visitId}?sent=1`);
}
