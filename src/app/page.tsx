import { redirect } from "next/navigation";
import Link from "next/link";
import { currentStaff, homeFor } from "@/lib/auth";
import LoginForm from "./LoginForm";
import Reveal from "@/components/Reveal";
import LandingTopbar from "@/components/LandingTopbar";
import FeatureShowcase from "@/components/FeatureShowcase";
import FooterWordmark from "@/components/FooterWordmark";
import FooterWaveform from "@/components/FooterWaveform";
import LandingMotion from "@/components/LandingMotion";

export default async function Home() {
  const staff = await currentStaff();
  if (staff) redirect(homeFor(staff.role));

  return (
    <>
      <LandingMotion />
      <LandingTopbar />

      {/* ── Hero ── */}
      <section className="hero-duna">
        {/* Full-width illustration */}
        <div className="hero-illus-wrap">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/hero-illustration.jpg"
            alt="Rural Karnataka Primary Health Centre veranda — a village woman speaking Kannada to a doctor listening with a voice tablet"
            className="hero-illus-img"
          />
          <div className="hero-illus-fade" />
        </div>

        {/* Centred text block */}
        <div className="hero-text-block">
          <div className="hero-tagline-highlight">
            <span className="hero-tagline-dot" aria-hidden="true" />
            <span>Your words, our care</span>
          </div>

          <h1 className="hero-duna-h1">
            Turn spoken Kannada into clinical records<br />
            Send care plans back in her voice
          </h1>

          <div className="hero-duna-actions">
            <a href="#sign-in" className="btn-pill-dark">
              <span>Try the seeded demo</span>
              <span className="btn-arrow" aria-hidden="true">→</span>
            </a>
            <a href="#how-it-works" className="btn-pill-outline">
              <span>How it works</span>
            </a>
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

      {/* ── Clinical ticker ribbon ── */}
      <div className="ticker-band" aria-hidden="true">
        <div className="ticker-track">
          {[0, 1].map((dup) => (
            <div key={dup} className="ticker-group">
              <span>Your words, our care</span>
              <span className="ticker-dot" />
              <span className="kn">ಕನ್ನಡ ಧ್ವನಿ</span>
              <span className="ticker-dot" />
              <span>100% Offline Kannada ASR</span>
              <span className="ticker-dot" />
              <span>Audio Provenance on Every Fact</span>
              <span className="ticker-dot" />
              <span>Zero API Keys</span>
              <span className="ticker-dot" />
              <span>Voice-Confirmed Care Plans</span>
              <span className="ticker-dot" />
            </div>
          ))}
        </div>
      </div>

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
            <div className="card sign-in-card" style={{ padding: 28 }}>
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
      <footer className="footer-brand">
        <div className="footer-brand-inner">
          {/* Top CTA row */}
          <div className="footer-brand-cta">
            <h2 className="footer-brand-headline">
              Your words, <span className="footer-brand-accent">our care</span><br />
              Built for every rural PHC
            </h2>
            <a href="#sign-in" className="footer-brand-btn">
              <span>Try the seeded demo</span>
              <span className="btn-arrow" aria-hidden="true">→</span>
            </a>
          </div>

          {/* Interactive live voice waveform divider */}
          <FooterWaveform />

          {/* Links grid */}
          <div className="footer-brand-cols">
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

          {/* Giant Logo + Interactive SwasthVaani lockup */}
          <div className="footer-brand-lockup">
            <svg
              className="footer-brand-emblem"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 64 64"
              fill="none"
              aria-hidden="true"
            >
              <rect width="64" height="64" rx="16" fill="#f7f4ed" />
              <text
                x="27"
                y="45"
                textAnchor="middle"
                fontFamily="'Noto Sans Kannada', 'Nirmala UI', 'Tunga', Georgia, serif"
                fontSize="36"
                fontWeight="600"
                fill="#0d5b52"
              >
                ಸ
              </text>
              <path
                d="M41.5 16.5 A14 14 0 0 1 48 28.5"
                stroke="#b86f1c"
                strokeWidth="3.8"
                strokeLinecap="round"
              />
              <path
                d="M44.5 11.5 A20 20 0 0 1 53.5 29"
                stroke="#b86f1c"
                strokeWidth="3.8"
                strokeLinecap="round"
              />
            </svg>
            <FooterWordmark />
          </div>

          {/* Bottom copyright */}
          <div className="footer-brand-bottom">
            <span>© 2026 SwasthVaani · Your words, our care · No diagnosis. No medicine suggestion.</span>
          </div>
        </div>
      </footer>
    </>
  );
}
