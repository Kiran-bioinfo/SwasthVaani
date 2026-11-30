import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";

export const metadata: Metadata = { title: "Inbox" };
import { getDb } from "@/lib/db";
import Shell from "@/components/Shell";
import PageHeader from "@/components/PageHeader";
import PageFoot from "@/components/PageFoot";
import { hhmm } from "@/lib/format";
import { updateInboxStatus } from "../actions";

type InboxRow = {
  id: string;
  body: string | null;
  status: string;
  danger_flag: boolean;
  created_at: string;
  patient_name: string | null;
  patient_code: string | null;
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
    <Shell
      staff={staff}
      active="/doctor/inbox"
      nav={[{ href: "/doctor", label: "Today" }, { href: "/doctor/inbox", label: "Inbox" }]}
    >
      <main className="page">
        <PageHeader
          eyebrow="Patient replies"
          title="Inbox"
          sub={
            <>
              {counts.new} new, {counts.seen} seen, {counts.called} called, {counts.closed} closed.
            </>
          }
        />

        <div className="stats">
          <div className={`stat${counts.new > 0 ? " is-teal" : ""}`}>
            <div className="stat-label">New</div>
            <div className="stat-value">{counts.new}</div>
            <div className="stat-note">waiting for review</div>
          </div>
          <div className={`stat${messages.some((m) => m.danger_flag && m.status !== "closed") ? " is-red" : ""}`}>
            <div className="stat-label">Danger flagged</div>
            <div className="stat-value">{messages.filter((m) => m.danger_flag && m.status !== "closed").length}</div>
            <div className="stat-note">call these first</div>
          </div>
          <div className="stat">
            <div className="stat-label">Closed</div>
            <div className="stat-value">{counts.closed}</div>
            <div className="stat-note">handled</div>
          </div>
        </div>

        {messages.length === 0 ? (
          <section className="card">
            <div className="empty">
              <div className="empty-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
                </svg>
              </div>
              <div className="empty-title">Nothing in the inbox</div>
              <div className="empty-line">
                When a patient replies to a care plan, their message appears here with its danger flag and visit
                context.
              </div>
            </div>
          </section>
        ) : (
          <section className="card">
            <div className="card-head">
              <h2>Messages</h2>
              <span style={{ flex: 1 }} />
              <span className="mono small muted">{messages.length}</span>
            </div>
            <div>
              {messages.map((m) => (
                <div
                  key={m.id}
                  className="fact"
                  style={{
                    gridTemplateColumns: "1fr auto",
                    background: m.status === "new" ? "rgba(13, 91, 82, 0.025)" : undefined,
                    borderLeft: m.danger_flag ? "3px solid var(--red)" : m.status === "new" ? "3px solid var(--teal)" : "3px solid transparent",
                    paddingLeft: 16,
                  }}
                >
                  <div>
                    <div className="row" style={{ gap: 8, marginBottom: 4 }}>
                      {m.danger_flag ? <span className="chip chip-red">danger</span> : null}
                      <span
                        className={`chip ${
                          m.status === "new" ? "chip-teal" : m.status === "closed" ? "chip-green" : m.status === "called" ? "chip-saffron" : ""
                        }`}
                      >
                        {m.status}
                      </span>
                      <span className="tiny muted">{hhmm(m.created_at)}</span>
                    </div>
                    <div className="small" style={{ lineHeight: 1.55 }}>{m.body ?? "(audio message)"}</div>
                    <div className="tiny muted" style={{ marginTop: 4 }}>
                      {m.patient_name ?? "Unknown"}
                      {m.patient_code ? ` · ${m.patient_code}` : ""}
                      {m.visit_code ? ` · ${m.visit_code}` : ""}
                    </div>
                  </div>
                  <div className="fact-tools">
                    {m.status === "new" ? (
                      <form action={updateInboxStatus}>
                        <input type="hidden" name="message_id" value={m.id} />
                        <input type="hidden" name="status" value="seen" />
                        <button className="btn btn-sm" type="submit" aria-label="Mark as seen">
                          Seen
                        </button>
                      </form>
                    ) : null}
                    {m.status === "seen" ? (
                      <form action={updateInboxStatus}>
                        <input type="hidden" name="message_id" value={m.id} />
                        <input type="hidden" name="status" value="called" />
                        <button className="btn btn-sm" type="submit" aria-label="Mark as called">
                          Called
                        </button>
                      </form>
                    ) : null}
                    {m.status !== "closed" ? (
                      <form action={updateInboxStatus}>
                        <input type="hidden" name="message_id" value={m.id} />
                        <input type="hidden" name="status" value="closed" />
                        <button className="btn btn-sm" type="submit" aria-label="Close message">
                          Close
                        </button>
                      </form>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <PageFoot />
      </main>
    </Shell>
  );
}
