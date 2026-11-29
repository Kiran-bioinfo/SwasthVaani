import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isValidUuid } from "@/lib/audio-path";
import Shell from "@/components/Shell";
import VisitWorkspace from "./VisitWorkspace";

async function resolveVisitId(param: string, doctorId: string) {
  const db = await getDb();
  if (isValidUuid(param)) return param;
  const code = String(param).toUpperCase();
  const [row] = await db.query<{ id: string }>(
    `select id from visits where code = $1 and doctor_id = $2`,
    [code, doctorId],
  );
  return row?.id ?? null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const doctor = await requireStaff("doctor").catch(() => null);
  const { id } = await params;
  if (!doctor) return { title: "Visit" };
  const visitId = await resolveVisitId(id, doctor.id);
  if (!visitId) return { title: "Visit" };
  const db = await getDb();
  const [row] = await db.query<{ code: string }>(`select code from visits where id = $1 and doctor_id = $2`, [visitId, doctor.id]);
  return { title: row?.code ? `Visit ${row.code}` : "Visit" };
}

export default async function VisitPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sent?: string }>;
}) {
  const doctor = await requireStaff("doctor");
  const { id } = await params;
  const visitId = await resolveVisitId(id, doctor.id);
  if (!visitId) notFound();
  const { sent } = await searchParams;
  const db = await getDb();

  const [visit] = await db.query<{
    id: string; code: string; status: string; chief_complaint: string | null;
    started_at: string; patient_id: string; patient_name: string; patient_code: string;
    phone: string; year_of_birth: number | null; clinic_name: string; clinic_code: string;
  }>(
    `select v.id, v.code, v.status, v.chief_complaint, v.started_at::text,
            p.id as patient_id, p.full_name as patient_name, p.code as patient_code,
            p.phone, p.year_of_birth, c.name as clinic_name, c.code as clinic_code
     from visits v
     join patients p on p.id = v.patient_id
     join clinics c on c.id = v.clinic_id
     where v.id = $1 and v.doctor_id = $2`,
    [visitId, doctor.id],
  );
  if (!visit) notFound();

  const utterances = await db.query<{
    id: string; seq: number; speaker: string; kind: string;
    transcript_original: string | null; transcript_en: string | null;
    confidence: number | null; audio_path: string | null;
  }>(
    `select id, seq, speaker, kind, transcript_original, transcript_en, confidence, audio_path
     from utterances where visit_id = $1 order by seq`,
    [visitId],
  );

  const facts = await db.query<{
    id: string; label: string; value: string | null; source: string;
    confidence: number | null; doctor_edited: boolean; is_red_flag: boolean; utterance_id: string | null;
    amended_of: string | null; amended_at: string | null; amended_by: string | null; amendment_reason: string | null;
    acknowledged_at: string | null; acknowledged_by: string | null; resolved_at: string | null;
  }>(
    `select id, label, value, source, confidence, doctor_edited, is_red_flag, utterance_id,
            amended_of, amended_at::text, amended_by, amendment_reason, acknowledged_at::text, acknowledged_by, resolved_at::text
     from facts where visit_id = $1 and amended_at is null order by is_red_flag desc, created_at`,
    [visitId],
  );

  const questions = await db.query<{
    id: string; seq: number; question_kn: string; question_en: string | null; answer_yes_no: boolean | null;
  }>(
    `select id, seq, question_kn, question_en, answer_yes_no
     from followup_questions where visit_id = $1 order by seq`,
    [visitId],
  );

  const [plan] = await db.query<{
    advice_en: string | null; advice_kn: string | null; warning_signs_kn: string | null;
    medicines: any; recheck_days: number | null; confirmed_by_patient: boolean;
  }>(
    `select advice_en, advice_kn, warning_signs_kn, medicines, recheck_days, confirmed_by_patient
     from care_plans where visit_id = $1`,
    [visitId],
  );

  const [delivery] = await db.query<{ status: string; sent_at: string | null }>(
    `select status, sent_at::text from deliveries where visit_id = $1 order by sent_at desc nulls last limit 1`,
    [visitId],
  );

  return (
    <Shell staff={doctor} nav={[{ href: "/doctor", label: "Today" }, { href: "/doctor/inbox", label: "Inbox" }]}>
      <VisitWorkspace
        visit={{ ...visit, age: visit.year_of_birth ? new Date().getFullYear() - visit.year_of_birth : null }}
        utterances={utterances}
        facts={facts}
        questions={questions}
        plan={
          plan
            ? { ...plan, medicines: Array.isArray(plan.medicines) ? plan.medicines : [] }
            : null
        }
        delivery={delivery ?? null}
        justSent={sent === "1"}
      />
    </Shell>
  );
}
