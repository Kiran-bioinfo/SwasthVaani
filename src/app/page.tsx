import { redirect } from "next/navigation";
import Link from "next/link";
import { currentStaff, homeFor } from "@/lib/auth";
import LoginForm from "./LoginForm";
import Reveal from "@/components/Reveal";
import LandingTopbar from "@/components/LandingTopbar";
import FeatureShowcase from "@/components/FeatureShowcase";
import FooterWordmark from "@/components/FooterWordmark";

export default async function Home() {
  const staff = await currentStaff();
  if (staff) redirect(homeFor(staff.role));

  return (
    <>
      <LandingTopbar />

      {/* ── Hero ── */}
      <section className="hero-duna">
        {/* Full-width illustration */}
        <div className="hero-illus-wrap">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/hero-illustration.webp"
            alt="Karnataka sunrise landscape — rolling paddy fields and hills leading to a rural health centre"
            className="hero-illus-img"
          />
          <div className="hero-illus-fade" />
        </div>

        {/* Centred text block */}
        <div className="hero-text-block">
          {/* Social proof pill */}
          <div className="hero-pill">
            Kannada-first · Voice-confirmed · Zero API keys
          </div>

          <h1 className="hero-duna-h1">
            She speaks Kannada.<br />
            The record keeps her voice.
          </h1>

          <p className="hero-duna-sub">
            SwasthVaani keeps her Kannada voice on every clinical fact and
            confirms the care plan before it reaches her phone.
          </p>

          <div className="hero-duna-actions">
            <a href="#sign-in" className="btn-pill-dark">Try the seeded demo</a>
            <a href="#how-it-works" className="btn-pill-outline">How it works</a>
          </div>
        </div>
      </section>

      {/* ── Metrics band ── */}
      <section className="band" id="evidence">
        <div className="band-inner">
          <Reveal>
            <div className="eyebrow" style={{ marginBottom: 24 }}>The gap this closes</div>
            <div className="metrics-grid">
              <div className="metric-cell">
                <div className="metric-num">~3 min</div>
                <div className="metric-label">Average rural OPD consultation at a Primary Health Centre</div>
                <div className="metric-source">OPD utilisation studies</div>
              </div>
              <div className="metric-cell">
                <div className="metric-num">53%</div>
                <div className="metric-label">
                  Indian emergency clinicians who reported at least one critical incident
                  linked to poor communication in the past year
                </div>
                <div className="metric-source">Douglass et al., Int J Emerg Med 2021</div>
              </div>
              <div className="metric-cell">
                <div className="metric-num">100%</div>
                <div className="metric-label">
                  Care-plan lines locked behind patient Kannada voice confirmation before anything
                  reaches her phone
                </div>
                <div className="metric-source">SwasthVaani consent gate</div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── Feature showcase ── */}
      <section className="band showcase-band" id="how-it-works">
        <div className="band-inner" id="safety">
          <Reveal>
            <div className="showcase-header">
              <div className="feature-eyebrow" style={{ marginBottom: 10 }}>How it works</div>
              <h2 className="showcase-h2">
                Three clinic safeguards between her voice and her phone
              </h2>
            </div>
            <FeatureShowcase />
          </Reveal>
        </div>
      </section>

      {/* ── Sign-in band ── */}
      <section className="sign-in-band" id="sign-in">
        <div className="sign-in-inner">
          <Reveal>
            <div className="stack" style={{ gap: 24 }}>
              <div>
                <div className="feature-eyebrow" style={{ marginBottom: 14 }}>Staff access</div>
                <h2 style={{ fontSize: "clamp(26px, 3vw, 36px)", lineHeight: 1.1, letterSpacing: "-0.025em" }}>
                  Open the seeded demo in 30 seconds
                </h2>
              </div>
              <div className="stack" style={{ gap: 14 }}>
                <div className="card card-pad" style={{ padding: "16px 20px" }}>
                  <div className="eyebrow" style={{ marginBottom: 10 }}>60-second walkthrough</div>
                  <div className="stack" style={{ gap: 8 }}>
                    {[
                      { step: "1", text: "Sign in as dr.arjun, open visit VS-20261125-0001." },
                      { step: "2", text: "Press Replay on any fact — hear the exact seconds of her voice." },
                      { step: "3", text: "Delete a fact — it leaves the briefing but the audit log keeps the trace." },
                      { step: "4", text: "Press Play it in Kannada, then Approve and send." },
                      { step: "5", text: "Sign in as phc1042, then as admin — each role sees a different scope." },
                    ].map((item) => (
                      <div key={item.step} className="row" style={{ gap: 12, alignItems: "flex-start" }}>
                        <span
                          className="mono tiny"
                          style={{
                            minWidth: 20,
                            height: 20,
                            borderRadius: "50%",
                            background: "var(--teal-wash)",
                            color: "var(--teal-dark)",
                            display: "grid",
                            placeItems: "center",
                            flexShrink: 0,
                          }}
                        >
                          {item.step}
                        </span>
                        <span className="small" style={{ color: "#3c4a46" }}>{item.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="tiny muted">
                  Zero configuration — no API keys, no external database. Runs on embedded Postgres inside Docker.
                </p>
              </div>
            </div>
          </Reveal>
          <Reveal delay={80}>
            <div className="card" style={{ padding: 28 }}>
              <div className="stack" style={{ gap: 18 }}>
                <div>
                  <div className="eyebrow">Clinic sign in</div>
                  <h2 style={{ marginTop: 6, fontSize: 22 }}>Staff access</h2>
                  <p className="small muted" style={{ marginTop: 6 }}>
                    Patients never log in. Their only surface is the voice note on their phone.
                  </p>
                </div>
                <LoginForm />
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="footer-duna">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/footer-illustration.webp"
          alt="Rural Karnataka dusk landscape"
          className="footer-duna-bg"
        />
        <div className="footer-duna-scrim" />

        <div className="footer-duna-inner">
          <div className="footer-duna-cols">
            <div>
              <div className="footer-col-title">Product</div>
              <a href="#how-it-works">Audio provenance</a>
              <a href="#how-it-works">Voice confirmation</a>
              <a href="#sign-in">Seeded demo</a>
            </div>
            <div>
              <div className="footer-col-title">Clinical safety</div>
              <a href="#safety">Red-flag rules</a>
              <a href="#safety">Kannada playback</a>
              <a href="#evidence">Evidence baseline</a>
            </div>
            <div>
              <div className="footer-col-title">Roles</div>
              <a href="#sign-in">Doctor desk</a>
              <a href="#sign-in">PHC admin</a>
              <a href="#sign-in">Platform lookup</a>
            </div>
            <div>
              <div className="footer-col-title">Clinic</div>
              <span className="footer-col-text">PHC-1042 · Tumakuru</span>
              <span className="footer-col-text">Karnataka, India</span>
              <Link href="https://github.com/Kiran-bioinfo/SwasthVaani">GitHub repository</Link>
            </div>
          </div>

          <FooterWordmark />

          <div className="footer-duna-bottom">
            <div className="row" style={{ gap: 10 }}>
              <span className="brand-mark" style={{ width: 22, height: 22, fontSize: 12, borderRadius: 6 }}>ಸ</span>
              <span>© 2026 SwasthVaani · Scaler &amp; Wispr Flow Hackathon</span>
            </div>
            <div className="row" style={{ gap: 14, flexWrap: "wrap" }}>
              <span>No diagnosis. No medicine suggestion.</span>
              <span>·</span>
              <span className="mono" style={{ fontSize: 11.5 }}>Docker-only · Embedded Postgres</span>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
