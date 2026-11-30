import Link from "next/link";
import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";

export const metadata: Metadata = { title: "Today" };
import { getDb, DEMO } from "@/lib/db";
import Shell from "@/components/Shell";
import PageHeader from "@/components/PageHeader";
import PageFoot from "@/components/PageFoot";
import { hhmm } from "@/lib/format";
import { createVisit } from "./actions";

type VisitRow = {
  id: string;
  code: string;
  status: string;
  started_at: string;
  chief_complaint: string | null;
  patient_name: string;
  patient_code: string;
  facts: number;
  flags: number;
};

export default async function DoctorHome({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const doctor = await requireStaff("doctor");
  const { error } = await searchParams;
  const db = await getDb();

  const visits = await db.query<VisitRow>(
    `select v.id, v.code, v.status, v.started_at::text, v.chief_complaint,
            p.full_name as patient_name, p.code as patient_code,
            (select count(*)::int from facts f where f.visit_id = v.id and not f.is_red_flag and f.amended_at is null) as facts,
            (select count(*)::int from facts f where f.visit_id = v.id and f.is_red_flag and f.amended_at is null) as flags
     from visits v
     join patients p on p.id = v.patient_id
     where v.doctor_id = $1
     order by v.started_at desc
     limit 30`,
    [doctor.id],
  );

  const patients = await db.query<{ id: string; full_name: string; code: string }>(
    `select id, full_name, code from patients where clinic_id = $1 order by full_name`,
    [doctor.clinic_id],
  );

  const open = visits.filter((v) => ["recording", "review", "awaiting_confirm"].includes(v.status));
  const sent = visits.filter((v) => v.status === "sent");
  const openFlags = open.filter((v) => v.flags > 0).length;

  return (
    <Shell
      staff={doctor}
      active="/doctor"
      nav={[{ href: "/doctor", label: "Today" }, { href: "/doctor/inbox", label: "Inbox" }]}
    >
      <main className="page">
        <PageHeader
          eyebrow="Consultation desk"
          title="Today"
          sub={
            <>
              {open.length} open, {sent.length} sent. Every visit keeps the patient&apos;s own audio.
            </>
          }
          aside={
            <Link href={`/doctor/visit/${DEMO.visitCode}`} className="btn btn-ghost btn-sm">
              Open the seeded visit
            </Link>
          }
        />

        {error ? <div className="banner banner-saffron small" style={{ marginBottom: 16 }}>{error}</div> : null}

        <div className="stats">
          <div className="stat">
            <div className="stat-label">Open visits</div>
            <div className="stat-value">{open.length}</div>
            <div className="stat-note">{open.length === 0 ? "nothing in progress" : "waiting on you"}</div>
          </div>
          <div className="stat">
            <div className="stat-label">Sent today</div>
            <div className="stat-value">{sent.length}</div>
            <div className="stat-note">of {visits.length} visits</div>
          </div>
          <div className={`stat${openFlags > 0 ? " is-red" : ""}`}>
            <div className="stat-label">Red flags open</div>
            <div className="stat-value">{openFlags}</div>
            <div className="stat-note">{openFlags > 0 ? "acknowledge before sending" : "none waiting"}</div>
          </div>
        </div>

        <div className="grid-2">
          <section className="card">
            <div className="card-head">
              <h2>Visits</h2>
              <span style={{ flex: 1 }} />
              <span className="mono small muted">{visits.length}</span>
            </div>
            {visits.length === 0 ? (
              <div className="empty">
                <div className="empty-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                    <path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z" />
                    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                  </svg>
                </div>
                <div className="empty-title">No visits yet</div>
                <div className="empty-line">
                  Start one on the right. The patient speaks Kannada; the record keeps her voice and drafts the
                  English notes beside it.
                </div>
              </div>
            ) : (
              <div className="table-wrap visits-table-wrap">
                <table className="visits-table">
                  <thead>
                    <tr>
                      <th>Patient</th>
                      <th className="col-visit">Visit</th>
                      <th className="col-started">Started</th>
                      <th>State</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {visits.map((v) => (
                      <tr key={v.id}>
                        <td>
                          <Link href={`/doctor/visit/${v.code}`} className="strong visit-patient-link">
                            {v.patient_name}
                          </Link>
                          <div className="tiny mono muted">
                            {v.patient_code}
                            <span className="mobile-only-meta"> · {v.code} · {hhmm(v.started_at)}</span>
                          </div>
                        </td>
                        <td className="mono tiny col-visit">{v.code}</td>
                        <td className="small col-started">{hhmm(v.started_at)}</td>
                        <td>
                          {v.status === "sent" ? (
                            <span className="chip chip-green">sent</span>
                          ) : v.status === "awaiting_confirm" ? (
                            <span className="chip chip-saffron">needs confirmation</span>
                          ) : (
                            <span className="chip chip-teal">{v.status}</span>
                          )}
                          {v.flags > 0 ? <span className="chip chip-red" style={{ marginLeft: 8 }}>red flag</span> : null}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <Link href={`/doctor/visit/${v.code}`} className="btn btn-sm">
                            Open
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Start a visit</h2>
            </div>
            <form action={createVisit} className="card-body stack">
              <div className="field">
                <label htmlFor="patient_id">Existing patient</label>
                <select id="patient_id" name="patient_id" defaultValue="">
                  <option value="">Choose a patient…</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="row" style={{ gap: 12 }}>
                <span className="rule" style={{ flex: 1 }} />
                <span className="tiny muted">or register someone new</span>
                <span className="rule" style={{ flex: 1 }} />
              </div>

              <div className="field">
                <label htmlFor="new_name">New patient name</label>
                <input id="new_name" name="new_name" type="text" placeholder="Only if not listed above" />
              </div>

              <div className="field">
                <label htmlFor="new_phone">Mobile number</label>
                <input id="new_phone" name="new_phone" type="tel" placeholder="10 digits" />
                <span className="hint">Shown masked on the next screen. The patient confirms it before anything is sent.</span>
              </div>

              <label className="row small" style={{ gap: 8, alignItems: "flex-start" }}>
                <input type="checkbox" name="consent_recording" style={{ marginTop: 3 }} />
                <span>
                  Patient agreed to be recorded and transcribed. Recorded as verbal consent, witnessed by me.
                </span>
              </label>

              <label className="row small" style={{ gap: 8, alignItems: "flex-start" }}>
                <input type="checkbox" name="consent_messaging" style={{ marginTop: 3 }} />
                <span>
                  Patient agreed to receive the care plan on their phone.
                </span>
              </label>

              <button className="btn btn-primary" type="submit">
                Start recording
              </button>
            </form>
          </section>
        </div>

        <PageFoot />
      </main>
    </Shell>
  );
}
