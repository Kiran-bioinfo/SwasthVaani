import Link from "next/link";
import type { Metadata } from "next";
import { getDb, DEMO } from "@/lib/db";
import PatientAppSim, { type PatientMedicine } from "@/components/PatientAppSim";

export const metadata: Metadata = {
  title: "Patient App Simulation · SwasthVaani",
};

export default async function PatientDemoPage({
  searchParams,
}: {
  searchParams: Promise<{ visit?: string }>;
}) {
  const { visit: visitParam } = await searchParams;
  const targetCode = (visitParam || DEMO.visitCode).toUpperCase();
  const db = await getDb();

  const [visit] = await db.query<{
    id: string;
    code: string;
    patient_name: string;
    patient_code: string;
    clinic_code: string;
    clinic_name: string;
  }>(
    `select v.id, v.code, p.full_name as patient_name, p.code as patient_code,
            c.code as clinic_code, c.name as clinic_name
     from visits v
     join patients p on p.id = v.patient_id
     join clinics c on c.id = v.clinic_id
     where v.code = $1
     limit 1`,
    [targetCode],
  );

  if (!visit) {
    return (
      <main className="page" style={{ maxWidth: 520, margin: "48px auto", textAlign: "center" }}>
        <h1>Visit not found</h1>
        <p className="small muted" style={{ marginTop: 8 }}>
          Could not find visit <span className="mono">{targetCode}</span>.
        </p>
        <Link href="/" className="btn btn-primary" style={{ marginTop: 16 }}>
          Back to SwasthVaani
        </Link>
      </main>
    );
  }

  const [plan] = await db.query<{
    advice_en: string | null;
    advice_kn: string | null;
    warning_signs_kn: string | null;
    medicines: unknown;
    recheck_days: number | null;
    confirmed_by_patient: boolean;
  }>(
    `select advice_en, advice_kn, warning_signs_kn, medicines, recheck_days, confirmed_by_patient
     from care_plans where visit_id = $1`,
    [visit.id],
  );

  const facts = await db.query<{ label: string; value: string | null }>(
    `select label, value from facts where visit_id = $1 and amended_at is null and not is_red_flag order by created_at`,
    [visit.id],
  );

  const medicines: PatientMedicine[] = Array.isArray(plan?.medicines)
    ? (plan.medicines as PatientMedicine[])
    : [];

  return (
    <main className="patient-demo-shell">
      <div className="patient-demo-bar">
        <Link href="/" className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/mark.svg" alt="" className="brand-mark" width={28} height={28} />
          <span className="brand-lockup">
            <span className="brand-name">SwasthVaani Patient App</span>
            <span className="brand-tagline">Offline-ready companion · Upcoming feature simulation</span>
          </span>
        </Link>
        <div className="row" style={{ gap: 8 }}>
          <span className="mono small muted">{visit.code}</span>
          <Link href="/" className="btn btn-sm">
            Back to clinic
          </Link>
        </div>
      </div>

      <div className="patient-demo-stage">
        <PatientAppSim
          visitId={visit.id}
          visitCode={visit.code}
          clinicCode={visit.clinic_code}
          patientName={visit.patient_name}
          patientCode={visit.patient_code}
          adviceKn={plan?.advice_kn ?? ""}
          adviceEn={plan?.advice_en ?? ""}
          warningKn={plan?.warning_signs_kn ?? ""}
          medicines={medicines}
          recheckDays={plan?.recheck_days ?? 3}
          confirmedInitial={Boolean(plan?.confirmed_by_patient)}
          factsSummary={facts.map((f) => (f.value ? `${f.label}: ${f.value}` : f.label))}
        />
      </div>
    </main>
  );
}
