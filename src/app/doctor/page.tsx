import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getDb, DEMO } from "@/lib/db";
import Shell from "@/components/Shell";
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

  return (
    <Shell staff={doctor} nav={[{ href: "/doctor", label: "Today" }, { href: "/doctor/inbox", label: "Inbox" }]}>
      <main className="page">
        <div className="row-between" style={{ marginBottom: 22 }}>
          <div>
            <div className="eyebrow">Consultation desk</div>
            <h1 style={{ marginTop: 4 }}>Today</h1>
            <p className="small muted" style={{ marginTop: 4 }}>
              {open.length} open, {sent.length} sent. Every visit keeps the patient&apos;s own audio.
            </p>
          </div>
          <Link href={`/doctor/visit/${DEMO.visitId}`} className="btn">
            Open the seeded demo visit
          </Link>
        </div>

        {error ? <div className="banner banner-saffron small" style={{ marginBottom: 18 }}>{error}</div> : null}

        <div className="grid-3" style={{ marginBottom: 24 }}>
          <div className="card card-pad">
            <div className="eyebrow">Open visits</div>
            <div className="serif-num" style={{ marginTop: 6 }}>{open.length}</div>
          </div>
          <div className="card card-pad">
            <div className="eyebrow">Sent today</div>
            <div className="serif-num" style={{ marginTop: 6 }}>{sent.length}</div>
          </div>
          <div className="card card-pad">
            <div className="eyebrow">Red flags open</div>
            <div className="serif-num" style={{ marginTop: 6, color: open.some((v) => v.flags) ? "var(--red)" : undefined }}>
              {open.filter((v) => v.flags > 0).length}
            </div>
          </div>
        </div>

        <div className="grid-2">
          <section className="card">
            <div className="card-head">
              <h2>Visits</h2>
              <span className="spacer" style={{ flex: 1 }} />
              <span className="chip">{visits.length}</span>
            </div>
            {visits.length === 0 ? (
              <div className="card-body">
                <div className="empty">No visits yet. Start one on the right.</div>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Visit</th>
                    <th>Started</th>
                    <th>State</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visits.map((v) => (
                    <tr key={v.id}>
                      <td>
                        <div className="strong">{v.patient_name}</div>
                        <div className="tiny mono muted">{v.patient_code}</div>
                      </td>
                      <td className="mono tiny">{v.code}</td>
                      <td className="small">{hhmm(v.started_at)}</td>
                      <td>
                        {v.status === "sent" ? (
                          <span className="chip chip-green">sent</span>
                        ) : v.status === "awaiting_confirm" ? (
                          <span className="chip chip-saffron">needs confirmation</span>
                        ) : (
                          <span className="chip chip-teal">{v.status}</span>
                        )}
                        {v.flags > 0 ? <span className="chip chip-red" style={{ marginLeft: 6 }}>red flag</span> : null}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <Link href={`/doctor/visit/${v.id}`} className="btn btn-sm">
                          Open
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
                  <option value="">New patient</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.code})
                    </option>
                  ))}
                </select>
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
      </main>
    </Shell>
  );
}
