import { requireStaff } from "@/lib/auth";
import { getDb } from "@/lib/db";
import Shell from "@/components/Shell";
import { hhmm } from "@/lib/format";
import { updateInboxStatus } from "../actions";

type InboxRow = {
  id: string; body: string | null; status: string; danger_flag: boolean;
  created_at: string; patient_name: string | null; patient_code: string | null;
  visit_code: string | null;
};

export default async function InboxPage() {
  const staff = await requireStaff("doctor");
  const db = await getDb();

  const messages = await db.query<InboxRow>(
    `select im.id, im.body, im.status, im.danger_flag, im.created_at::text,
            p.full_name as patient_name, p.code as patient_code,
            v.code as visit_code
     from inbound_messages im
     left join patients p on p.id = im.patient_id
     left join visits v on v.id = im.visit_id
     where im.clinic_id = $1
     order by im.danger_flag desc, im.created_at desc
     limit 50`,
    [staff.clinic_id],
  );

  const counts = {
    new: messages.filter((m) => m.status === "new").length,
    seen: messages.filter((m) => m.status === "seen").length,
    called: messages.filter((m) => m.status === "called").length,
    closed: messages.filter((m) => m.status === "closed").length,
  };

  return (
    <Shell staff={staff} nav={[{ href: "/doctor", label: "Today" }, { href: "/doctor/inbox", label: "Inbox" }]}>
      <main className="page">
        <div className="row-between" style={{ marginBottom: 22 }}>
          <div>
            <div className="eyebrow">Patient replies</div>
            <h1 style={{ marginTop: 4 }}>Inbox</h1>
            <p className="small muted" style={{ marginTop: 4 }}>
              {counts.new} new, {counts.seen} seen, {counts.called} called, {counts.closed} closed.
            </p>
          </div>
        </div>

        {messages.length === 0 ? (
          <div className="card card-pad">
            <div className="empty">No messages yet. Patient replies will appear here.</div>
          </div>
        ) : (
          <section className="card">
            <div className="card-head">
              <h2>Messages</h2>
              <span style={{ flex: 1 }} />
              <span className="chip">{messages.length}</span>
            </div>
            <div>
              {messages.map((m) => (
                <div key={m.id} className="fact" style={{ gridTemplateColumns: "1fr auto" }}>
                  <div>
                    <div className="row" style={{ gap: 8, marginBottom: 4 }}>
                      {m.danger_flag ? <span className="chip chip-red">danger</span> : null}
                      <span className={`chip ${m.status === "new" ? "chip-saffron" : m.status === "closed" ? "chip-green" : ""}`}>
                        {m.status}
                      </span>
                      <span className="tiny muted">{hhmm(m.created_at)}</span>
                    </div>
                    <div className="small">{m.body ?? "(audio message)"}</div>
                    <div className="tiny muted" style={{ marginTop: 4 }}>
                      {m.patient_name ?? "Unknown"} {m.patient_code ? `· ${m.patient_code}` : ""} {m.visit_code ? `· ${m.visit_code}` : ""}
                    </div>
                  </div>
                  <div className="fact-tools">
                    {m.status === "new" ? (
                      <form action={updateInboxStatus}>
                        <input type="hidden" name="message_id" value={m.id} />
                        <input type="hidden" name="status" value="seen" />
                        <button className="btn btn-sm" type="submit" aria-label="Mark as seen">Seen</button>
                      </form>
                    ) : null}
                    {m.status === "seen" ? (
                      <form action={updateInboxStatus}>
                        <input type="hidden" name="message_id" value={m.id} />
                        <input type="hidden" name="status" value="called" />
                        <button className="btn btn-sm" type="submit" aria-label="Mark as called">Called</button>
                      </form>
                    ) : null}
                    {m.status !== "closed" ? (
                      <form action={updateInboxStatus}>
                        <input type="hidden" name="message_id" value={m.id} />
                        <input type="hidden" name="status" value="closed" />
                        <button className="btn btn-sm" type="submit" aria-label="Close message">Close</button>
                      </form>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </Shell>
  );
}
