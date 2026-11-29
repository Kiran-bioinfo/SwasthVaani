import { requireStaff } from "@/lib/auth";
import { getDb } from "@/lib/db";
import Shell from "@/components/Shell";
import { createClinic } from "@/app/admin/actions";

type ClinicRow = {
  id: string; code: string; name: string; district: string | null;
  doctors: number; patients: number; visits: number; sent: number;
};

type Hit = { kind: string; code: string; label: string; detail: string };

export default async function PlatformHome({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; error?: string }>;
}) {
  const platform = await requireStaff("platform_admin");
  const { q, error } = await searchParams;
  const db = await getDb();

  const clinics = await db.query<ClinicRow>(
    `select c.id, c.code, c.name, c.district,
            (select count(*)::int from staff s where s.clinic_id = c.id and s.role = 'doctor') as doctors,
            (select count(*)::int from patients p where p.clinic_id = c.id) as patients,
            (select count(*)::int from visits v where v.clinic_id = c.id) as visits,
            (select count(*)::int from visits v where v.clinic_id = c.id and v.status = 'sent') as sent
     from clinics c order by c.code`,
  );

  const audit = await db.query<{ action: string; entity: string; at: string; actor_role: string | null }>(
    `select action, entity, at::text, actor_role from audit_log order by at desc limit 12`,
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

  return (
    <Shell staff={platform} nav={[{ href: "/platform", label: "Platform" }]}>
      <main className="page">
        <div className="row-between" style={{ marginBottom: 22 }}>
          <div>
            <div className="eyebrow">Platform</div>
            <h1 style={{ marginTop: 4 }}>Clinics and support</h1>
            <p className="small muted" style={{ marginTop: 4 }}>
              Every clinic is an island. You see the shape of each one, never the inside of a consultation.
            </p>
          </div>
          <span className="mono small muted">{platform.code}</span>
        </div>

        {error ? <div className="banner banner-saffron small" style={{ marginBottom: 18 }}>{error}</div> : null}

        <div className="grid-3" style={{ marginBottom: 24 }}>
          <div className="card card-pad">
            <div className="eyebrow">Clinics</div>
            <div className="serif-num" style={{ marginTop: 6 }}>{clinics.length}</div>
          </div>
          <div className="card card-pad">
            <div className="eyebrow">Patients</div>
            <div className="serif-num" style={{ marginTop: 6 }}>
              {clinics.reduce((sum, c) => sum + c.patients, 0)}
            </div>
          </div>
          <div className="card card-pad">
            <div className="eyebrow">Plans sent</div>
            <div className="serif-num" style={{ marginTop: 6 }}>
              {clinics.reduce((sum, c) => sum + c.sent, 0)}
            </div>
          </div>
        </div>

        <div className="grid-2">
          <div className="stack" style={{ gap: 20 }}>
            <section className="card">
              <div className="card-head">
                <h2>Clinics</h2>
                <span style={{ flex: 1 }} />
                <span className="chip">{clinics.length}</span>
              </div>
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
                      <td>{c.sent} / {c.visits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="card">
              <div className="card-head">
                <h2>Support lookup</h2>
              </div>
              <div className="card-body stack">
                <form method="get" className="row" style={{ gap: 8 }}>
                  <input name="q" defaultValue={q ?? ""} placeholder="Paste any code: PHC-, ADM-, DR-, PT-, VS-" />
                  <button className="btn" type="submit">Find</button>
                </form>
                <p className="hint">
                  The code is not advertised to the patient. It is printed on the visit slip and the care plan footer, so
                  a relative can read it out to the helpline.
                </p>

                {q ? (
                  hits.length === 0 ? (
                    <div className="empty">No records match that code.</div>
                  ) : (
                    <table>
                      <tbody>
                        {hits.map((h, i) => (
                          <tr key={i}>
                            <td style={{ width: 70 }}>
                              <span className="chip">{h.kind}</span>
                            </td>
                            <td className="mono tiny">{h.code}</td>
                            <td className="strong">{h.label}</td>
                            <td className="small muted">{h.detail}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
                  <input id="password" name="password" type="text" placeholder="at least 6 characters" required minLength={6} />
                </div>
                <button className="btn btn-primary" type="submit">Create clinic and admin</button>
                <p className="hint">
                  The clinic admin then creates their own doctor accounts. You never handle doctor passwords.
                </p>
              </form>
            </section>

            <section className="card">
              <div className="card-head">
                <h2>Recent activity</h2>
              </div>
              <table>
                <tbody>
                  {audit.map((a, i) => (
                    <tr key={i}>
                      <td className="mono tiny">{a.action}</td>
                      <td className="small">{a.entity}</td>
                      <td className="tiny muted">
                        {new Date(a.at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </div>
      </main>
    </Shell>
  );
}
