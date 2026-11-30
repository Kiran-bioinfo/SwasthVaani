import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";

export const metadata: Metadata = { title: "Clinic" };
import { getDb } from "@/lib/db";
import Shell from "@/components/Shell";
import PageHeader from "@/components/PageHeader";
import PageFoot from "@/components/PageFoot";
import { createDoctor } from "@/app/admin/actions";

type DoctorRow = {
  id: string;
  code: string;
  full_name: string;
  username: string;
  last_login_at: string | null;
  visits: number;
  patients: number;
};

export default async function PhcHome({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; username?: string }>;
}) {
  const admin = await requireStaff("phc_admin");
  const { error, created, username } = await searchParams;
  const db = await getDb();

  const [clinic] = await db.query<{ name: string; code: string; district: string | null }>(
    `select name, code, district from clinics where id = $1`,
    [admin.clinic_id],
  );

  const doctors = await db.query<DoctorRow>(
    `select s.id, s.code, s.full_name, s.username, s.last_login_at::text,
            (select count(*)::int from visits v where v.doctor_id = s.id) as visits,
            (select count(distinct v.patient_id)::int from visits v where v.doctor_id = s.id) as patients
     from staff s
     where s.clinic_id = $1 and s.role = 'doctor'
     order by s.code`,
    [admin.clinic_id],
  );

  const [totals] = await db.query<{ patients: number; visits: number; sent: number }>(
    `select
       (select count(*)::int from patients where clinic_id = $1) as patients,
       (select count(*)::int from visits where clinic_id = $1) as visits,
       (select count(*)::int from visits where clinic_id = $1 and status = 'sent') as sent`,
    [admin.clinic_id],
  );

  return (
    <Shell staff={admin} active="/phc" nav={[{ href: "/phc", label: "Clinic" }]}>
      <main className="page">
        <PageHeader
          eyebrow="PHC administration"
          title={clinic?.name ?? "Clinic"}
          sub={
            <>
              {clinic?.district ? `${clinic.district}, ` : ""}Karnataka ·{" "}
              <span className="mono">{clinic?.code}</span>
            </>
          }
          aside={
            <div className="page-head-code">
              <div className="eyebrow">Your admin code</div>
              <div className="mono strong">{admin.code}</div>
            </div>
          }
        />

        {error ? <div className="banner banner-saffron small" style={{ marginBottom: 16 }}>{error}</div> : null}
        {created ? (
          <div className="banner banner-teal small" style={{ marginBottom: 16 }}>
            <strong>Doctor account created.</strong>{" "}
            Code: <span className="mono strong">{created}</span>
            {username ? (
              <>
                {" "}· Username: <span className="mono strong">{username}</span>
              </>
            ) : null}{" "}
            — ready to sign in immediately with the temporary password you entered.
          </div>
        ) : null}

        <div className="stats">
          <div className="stat">
            <div className="stat-label">Doctors</div>
            <div className="stat-value">{doctors.length}</div>
            <div className="stat-note">at this PHC</div>
          </div>
          <div className="stat">
            <div className="stat-label">Patients registered</div>
            <div className="stat-value">{totals?.patients ?? 0}</div>
            <div className="stat-note">in this clinic</div>
          </div>
          <div className="stat">
            <div className="stat-label">Plans sent</div>
            <div className="stat-value">{totals?.sent ?? 0}</div>
            <div className="stat-note">of {totals?.visits ?? 0} visits</div>
          </div>
        </div>

        <div className="grid-2 is-even">
          <section className="card">
            <div className="card-head">
              <h2>Doctors at this PHC</h2>
              <span style={{ flex: 1 }} />
              <span className="chip">{doctors.length}</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Code</th>
                    <th>Visits</th>
                    <th>Patients</th>
                    <th>Last sign in</th>
                  </tr>
                </thead>
                <tbody>
                  {doctors.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <div className="strong">{d.full_name}</div>
                        <div className="tiny mono muted">{d.username}</div>
                      </td>
                      <td className="mono tiny">{d.code}</td>
                      <td>{d.visits}</td>
                      <td>{d.patients}</td>
                      <td className="small muted">
                        {d.last_login_at
                          ? new Date(d.last_login_at).toLocaleString("en-IN", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })
                          : "never"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card-body" style={{ borderTop: "1px solid var(--line)" }}>
              <p className="hint">
                This screen shows doctor account details and aggregate counts. Clinical content stays inside the
                doctor&apos;s own visits.
              </p>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Add a doctor</h2>
            </div>
            <form action={createDoctor} className="card-body stack">
              <div className="field">
                <label htmlFor="full_name">Full name</label>
                <input id="full_name" name="full_name" type="text" placeholder="Dr Lakshmi Narayan" required />
              </div>
              <div className="field">
                <label htmlFor="username">Username</label>
                <input id="username" name="username" type="text" placeholder="dr.lakshmi" required />
              </div>
              <div className="field">
                <label htmlFor="password">Temporary password</label>
                <input
                  id="password"
                  name="password"
                  type="text"
                  placeholder="at least 6 characters"
                  required
                  minLength={6}
                />
                <span className="hint">Hand it over in person. The doctor changes it after the first sign in.</span>
              </div>
              <button className="btn btn-primary" type="submit">
                Create account
              </button>
              <p className="hint">
                A doctor code is assigned automatically, in the pattern DR-1042-09. It is used when someone calls the
                helpline and cannot explain which account is failing.
              </p>
            </form>
          </section>
        </div>

        <PageFoot />
      </main>
    </Shell>
  );
}
