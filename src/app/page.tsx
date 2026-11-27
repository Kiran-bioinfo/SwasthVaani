import { redirect } from "next/navigation";
import { currentStaff, homeFor } from "@/lib/auth";
import LoginForm from "./LoginForm";

export default async function Home() {
  const staff = await currentStaff();
  if (staff) redirect(homeFor(staff.role));

  return (
    <main className="page" style={{ maxWidth: 1040, paddingTop: 56 }}>
      <div className="grid-2" style={{ gridTemplateColumns: "1.15fr 0.85fr", gap: 48, alignItems: "center" }}>
        <section className="stack" style={{ gap: 22 }}>
          <div className="brand">
            <span className="brand-mark">ಸ</span>
            <span className="brand-name">SwasthVaani</span>
          </div>

          <div className="stack" style={{ gap: 14 }}>
            <h1 style={{ fontSize: 46, letterSpacing: "-0.02em", lineHeight: 1.05 }}>
              She speaks Kannada.
              <br />
              The record keeps her voice.
            </h1>
            <p className="lede" style={{ maxWidth: 460 }}>
              A clinic tool for the three minutes between the doorway and the prescription.
              The patient answers in her own words. The doctor reads a short English briefing,
              and every line replays the audio it came from.
            </p>
          </div>

          <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
            <span className="chip chip-teal">Kannada first</span>
            <span className="chip chip-teal">Every fact traceable</span>
            <span className="chip chip-teal">Plan confirmed before it is sent</span>
          </div>

          <div className="card" style={{ padding: 16, background: "#fcfaf4" }}>
            <div className="row" style={{ gap: 18, flexWrap: "wrap" }}>
              <div>
                <div className="eyebrow">Step one</div>
                <div className="small strong">Patient speaks</div>
                <div className="tiny muted">recorded in segments</div>
              </div>
              <span className="sep">/</span>
              <div>
                <div className="eyebrow">Step two</div>
                <div className="small strong">Doctor reviews</div>
                <div className="tiny muted">replay, edit, approve</div>
              </div>
              <span className="sep">/</span>
              <div>
                <div className="eyebrow">Step three</div>
                <div className="small strong">Plan reaches her phone</div>
                <div className="tiny muted">voice note in Kannada</div>
              </div>
            </div>
          </div>
        </section>

        <section className="card" style={{ padding: 26 }}>
          <div className="stack" style={{ gap: 18 }}>
            <div>
              <div className="eyebrow">Clinic sign in</div>
              <h2 style={{ marginTop: 4 }}>Staff access</h2>
              <p className="small muted" style={{ marginTop: 4 }}>
                Patients never log in. Their only surface is the chat on their phone.
              </p>
            </div>
            <LoginForm />
          </div>
        </section>
      </div>

      <footer className="row small muted" style={{ marginTop: 56, justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <span>SwasthVaani, a prototype for the Scaler and Wispr Flow hackathon.</span>
        <span className="mono">PHC-1042 · Karnataka</span>
      </footer>
    </main>
  );
}
