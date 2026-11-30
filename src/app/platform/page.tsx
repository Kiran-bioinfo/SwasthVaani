import Link from "next/link";
import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";

export const metadata: Metadata = { title: "Platform" };
import { getDb } from "@/lib/db";
import Shell from "@/components/Shell";
import PageHeader from "@/components/PageHeader";
import PageFoot from "@/components/PageFoot";
import { createClinic } from "@/app/admin/actions";

type ClinicRow = {
  id: string;
  code: string;
  name: string;
  district: string | null;
  doctors: number;
  patients: number;
  visits: number;
  sent: number;
};

type Hit = { kind: string; code: string; label: string; detail: string };

export default async function PlatformHome({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; error?: string; created?: string; admin?: string; username?: string }>;
}) {
  const platform = await requireStaff("platform_admin");
  const { q, error, created, admin: createdAdmin, username } = await searchParams;
  const db = await getDb();

  const clinics = await db.query<ClinicRow>(
    `select c.id, c.code, c.name, c.district,
            (select count(*)::int from staff s where s.clinic_id = c.id and s.role = 'doctor') as doctors,
            (select count(*)::int from patients p where p.clinic_id = c.id) as patients,
            (select count(*)::int from visits v where v.clinic_id = c.id) as visits,
            (select count(*)::int from visits v where v.clinic_id = c.id and v.status = 'sent') as sent
     from clinics c order by c.code`,
  );

  const audit = await db.query<{ action: string; entity: string; at: string; actor: string | null; clinic: string | null }>(
    `select a.action, a.entity, a.at::text,
            coalesce(s.code, case when a.actor_role = 'platform_admin' then 'PLT-0001' else null end) as actor,
            c.code as clinic
     from audit_log a
     left join staff s on s.id = a.actor_id
     left join clinics c on c.id = a.clinic_id
     order by a.at desc limit 5`,
  );

  let hits: Hit[] = [];
  if (q?.trim()) {
    const needle = `%${q.trim()}%`;
    const clinicHits = await db.query<Hit>(
      `select 'clinic' as kind, code, name as label, coalesce(district,'Karnataka') as detail
       from clinics where code ilike $1 or name ilike $1`,
      [needle],
    );
    const staffHits = await db.query<Hit>(
      `select 'staff' as kind, s.code, s.full_name as label,
              s.role::text || coalesce(' · ' || c.code, '') as detail
       from staff s left join clinics c on c.id = s.clinic_id
       where s.code ilike $1 or s.username ilike $1`,
      [needle],
    );
    const patientHits = await db.query<Hit>(
      `select 'patient' as kind, p.code, 'Patient record' as label,
              c.code || ' · record located' as detail
       from patients p join clinics c on c.id = p.clinic_id
       where p.code ilike $1`,
      [needle],
    );
    const visitHits = await db.query<Hit>(
      `select 'visit' as kind, v.code, v.status::text as label, c.code || ' · visit record' as detail
       from visits v join clinics c on c.id = v.clinic_id
       where v.code ilike $1
       order by v.started_at desc limit 10`,
      [needle],
    );
    hits = [...clinicHits, ...staffHits, ...patientHits, ...visitHits];
  }

  const totalPatients = clinics.reduce((sum, c) => sum + c.patients, 0);
  const totalSent = clinics.reduce((sum, c) => sum + c.sent, 0);

  return (
    <Shell staff={platform} active="/platform" nav={[{ href: "/platform", label: "Platform" }]}>
      <main className="page">
        <PageHeader
          eyebrow="Platform"
          title="Clinics and support"
          sub="Every clinic is an island. You see the shape of each one, never the inside of a consultation."
          aside={
            <div className="page-head-code">
              <div className="eyebrow">Signed in as</div>
              <div className="mono strong">{platform.code}</div>
            </div>
          }
        />

        {error ? <div className="banner banner-saffron small" style={{ marginBottom: 16 }}>{error}</div> : null}
        {created ? (
          <div className="banner banner-teal small" style={{ marginBottom: 16 }}>
            <strong>Clinic and admin created.</strong>{" "}
            Clinic: <span className="mono strong">{created}</span>
            {createdAdmin ? (
              <>
                {" "}· Admin code: <span className="mono strong">{createdAdmin}</span>
              </>
            ) : null}
            {username ? (
              <>
                {" "}· Username: <span className="mono strong">{username}</span>
              </>
            ) : null}{" "}
            — ready to sign in immediately.
          </div>
        ) : null}

        <div className="stats">
          <div className="stat">
            <div className="stat-label">Clinics</div>
            <div className="stat-value">{clinics.length}</div>
            <div className="stat-note">registered</div>
          </div>
          <div className="stat">
            <div className="stat-label">Patients</div>
            <div className="stat-value">{totalPatients}</div>
            <div className="stat-note">across all clinics</div>
          </div>
          <div className="stat">
            <div className="stat-label">Plans sent</div>
            <div className="stat-value">{totalSent}</div>
            <div className="stat-note">care plans delivered</div>
          </div>
        </div>

        <div className="grid-2 is-even">
          <div className="stack" style={{ gap: 20 }}>
            <section className="card">
              <div className="card-head">
                <h2>Clinics</h2>
                <span style={{ flex: 1 }} />
                <span className="mono small muted">{clinics.length}</span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Clinic</th>
                      <th>Code</th>
                      <th>Doctors</th>
                      <th>Patients</th>
                      <th>Sent</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clinics.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <div className="strong">{c.name}</div>
                          <div className="tiny muted">{c.district ?? "Karnataka"}</div>
                        </td>
                        <td className="mono tiny">{c.code}</td>
                        <td>{c.doctors}</td>
                        <td>{c.patients}</td>
                        <td>
                          {c.sent} / {c.visits}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card">
              <div className="card-head">
                <h2>Support lookup</h2>
              </div>
              <div className="card-body stack">
                <form method="get" className="row" style={{ gap: 8 }}>
                  <input
                    name="q"
                    defaultValue={q ?? ""}
                    placeholder="Search code (PHC-, DR-, PT-, VS-)"
                    style={{ flex: 1 }}
                  />
                  <button className="btn" type="submit">
                    Find
                  </button>
                  {q ? (
                    <Link href="/platform" className="btn btn-ghost">
                      Clear
                    </Link>
                  ) : null}
                </form>
                <p className="hint">
                  The code is not advertised to the patient. It is printed on the visit slip and the care plan footer, so
                  a relative can read it out to the helpline.
                </p>

                {q ? (
                  hits.length === 0 ? (
                    <div className="empty" style={{ padding: "24px 16px" }}>
                      <div className="empty-title" style={{ fontSize: 15 }}>No records match that code</div>
                      <div className="empty-line">Try the clinic, staff, patient, or visit code printed on the slip.</div>
                    </div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <tbody>
                          {hits.map((h, i) => (
                            <tr key={i}>
                              <td style={{ width: 72 }}>
                                <span className="chip">{h.kind}</span>
                              </td>
                              <td className="mono tiny">{h.code}</td>
                              <td className="strong">{h.label}</td>
                              <td className="small muted">{h.detail}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : null}
              </div>
            </section>
          </div>

          <div className="stack" style={{ gap: 20 }}>
            <section className="card">
              <div className="card-head">
                <h2>Open a clinic</h2>
              </div>
              <form action={createClinic} className="card-body stack">
                <div className="field">
                  <label htmlFor="name">Clinic name</label>
                  <input id="name" name="name" type="text" placeholder="Kunigal Rural PHC" required />
                </div>
                <div className="field">
                  <label htmlFor="district">District</label>
                  <input id="district" name="district" type="text" placeholder="Tumakuru" />
                </div>
                <div className="field">
                  <label htmlFor="username">PHC admin username</label>
                  <input id="username" name="username" type="text" placeholder="phc1043" required />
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
                </div>
                <button className="btn btn-primary" type="submit">
                  Create clinic and admin
                </button>
                <p className="hint">
                  The clinic admin then creates their own doctor accounts. You never handle doctor passwords.
                </p>
              </form>
            </section>

            <section className="card">
              <div className="card-head">
                <h2>Recent activity</h2>
              </div>
              <div className="table-wrap">
                <table>
                  <tbody>
                    {audit.map((a, i) => (
                      <tr key={i}>
                        <td>
                          <div className="mono tiny strong">{a.action}</div>
                          <div className="tiny muted">
                            {a.actor ?? "system"}
                            {a.clinic ? ` · ${a.clinic}` : ""}
                          </div>
                        </td>
                        <td className="small">{a.entity}</td>
                        <td className="tiny muted" style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                          {new Date(a.at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>

        <PageFoot />
      </main>
    </Shell>
  );
}
