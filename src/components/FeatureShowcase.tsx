"use client";

import { useEffect, useRef, useState } from "react";
import { RULES } from "@/lib/redflags";

const WAVE_BARS = [6, 12, 18, 10, 22, 14, 20, 8, 16, 24, 13, 19, 9, 15];

const BRIEFING_ROWS = [
  {
    id: "seg-1a",
    fact: "Stomach pain for 3 days, worse after meals",
    kn: "ನನಗೆ ಹೊಟ್ಟೆ ನೋವು ಇದೆ, ಮೂರು ದಿನ ಆಯಿತು. ತಿಂದ ಮೇಲೆ ಜಾಸ್ತಿ ಆಗುತ್ತೆ.",
    ts: "00:04 – 00:11",
    badge: "heard from patient",
    audio: "/demo/seg-1.mp3",
  },
  {
    id: "seg-2",
    fact: "No vomiting, no fever",
    kn: "ವಾಂತಿ ಆಗಿಲ್ಲ. ಜ್ವರ ಇಲ್ಲ.",
    ts: "00:14 – 00:19",
    badge: "heard from patient",
    audio: "/demo/seg-2.mp3",
  },
  {
    id: "seg-1b",
    fact: "Taking daily sugar tablets",
    kn: "ಸಕ್ಕರೆ ಟ್ಯಾಬ್ಲೆಟ್ ತಗೊಳ್ತಿದ್ದೀನಿ.",
    ts: "00:20 – 00:25",
    badge: "heard from patient",
    audio: "/demo/seg-1.mp3",
  },
];

const RED_FLAGS = RULES.map((r) => ({
  id: r.rule,
  kn: r.knExample,
  en: r.label,
  rule: `rule.${r.rule}`,
}));

const ITEMS = [
  {
    id: "provenance",
    step: "01",
    title: "Audio provenance",
    eyebrow: "Every fact traceable",
    description:
      "Tap any line in the English briefing to replay the exact seconds of her Kannada voice it came from. The original recording is never overwritten.",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="22" />
      </svg>
    ),
  },
  {
    id: "safety",
    step: "02",
    title: "Deterministic red flags",
    eyebrow: "Clinical safety",
    description:
      "Six emergency triggers — chest pain, breathlessness, fainting, bleeding, high fever, self-harm — are matched in Kannada and English by fixed rules, never by a model.",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
        <path d="M8 12h2l1.5-3 2 6 1.5-3H17" />
      </svg>
    ),
  },
  {
    id: "consent",
    step: "03",
    title: "Voice confirmation gate",
    eyebrow: "Consent gate",
    description:
      "The care plan is read aloud in Kannada. The send button stays locked until she hears it and confirms with a single tap — no literacy test.",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="5" y="2" width="14" height="20" rx="2" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    ),
  },
];

export default function FeatureShowcase() {
  const [active, setActive] = useState(0);

  // Stage 1 state: selected fact row + live audio playback
  const [selectedRow, setSelectedRow] = useState(0);
  const [playingClip, setPlayingClip] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Stage 2 state: selected deterministic trigger
  const [selectedFlag, setSelectedFlag] = useState(0);

  // Stage 3 state: heard plan + patient voice confirmation + sent confirmation
  const [planHeard, setPlanHeard] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [dispatched, setDispatched] = useState(false);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingClip(null);
  };

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const toggleClip = (key: string, src: string, onStart?: () => void) => {
    if (playingClip === key) {
      stopAudio();
      return;
    }
    stopAudio();
    onStart?.();
    try {
      const el = new Audio(src);
      audioRef.current = el;
      setPlayingClip(key);
      el.onended = () => {
        setPlayingClip(null);
        audioRef.current = null;
      };
      el.onerror = () => {
        setPlayingClip(null);
        audioRef.current = null;
      };
      void el.play().catch(() => {
        setPlayingClip(null);
        audioRef.current = null;
      });
    } catch {
      setPlayingClip(null);
    }
  };

  const switchTab = (idx: number) => {
    if (idx === active) return;
    stopAudio();
    setActive(idx);
  };

  const currentFlag = RED_FLAGS[selectedFlag];

  return (
    <div className="showcase-grid">
      {/* Left: Elevated live clinic stage */}
      <div className="showcase-stage">
        <div className="showcase-stage-glow" aria-hidden />

        <div key={ITEMS[active].id} className="showcase-window">
          {active === 0 && (
            <>
              <div className="sw-win-head">
                <div className="sw-win-meta">
                  <span className="sw-live-dot" aria-hidden />
                  <span className="mono sw-win-code">VS-20261125-0001</span>
                  <span className="sw-win-sep">·</span>
                  <span className="sw-win-patient">Jayamma</span>
                </div>
                <span className="sw-chip sw-chip-neutral">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <rect x="3" y="11" width="18" height="11" rx="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  Original audio locked
                </span>
              </div>

              <div className="sw-win-body">
                {BRIEFING_ROWS.map((row, idx) => {
                  const isSelected = selectedRow === idx;
                  const isPlaying = playingClip === row.id;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      className={`sw-fact-row${isSelected ? " is-selected" : ""}${isPlaying ? " is-playing" : ""}`}
                      onClick={() => {
                        setSelectedRow(idx);
                        toggleClip(row.id, row.audio);
                      }}
                    >
                      <span className="sw-play-btn" aria-hidden>
                        {isPlaying ? (
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                            <rect x="6" y="5" width="4" height="14" rx="1" />
                            <rect x="14" y="5" width="4" height="14" rx="1" />
                          </svg>
                        ) : (
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M8 5.5v13l11-6.5-11-6.5Z" />
                          </svg>
                        )}
                      </span>

                      <div className="sw-fact-main">
                        <div className="sw-fact-top">
                          <span className="sw-fact-title">{row.fact}</span>
                          <span className="mono sw-ts-pill">{row.ts}</span>
                        </div>
                        <div className="sw-fact-bottom">
                          <span className="kn sw-fact-kn">{row.kn}</span>
                        </div>
                        <div className="sw-fact-foot">
                          <div className="sw-wave" aria-hidden>
                            {WAVE_BARS.map((h, bi) => (
                              <span
                                key={bi}
                                className="sw-wave-bar"
                                style={
                                  {
                                    height: `${Math.round(h * 0.68)}px`,
                                    "--bar-i": bi,
                                  } as React.CSSProperties
                                }
                              />
                            ))}
                          </div>
                          <span className="sw-chip sw-chip-saffron">{row.badge}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="sw-win-foot">
                <span>Click any briefing line to replay Jayamma&apos;s recorded Kannada segment</span>
              </div>
            </>
          )}

          {active === 1 && (
            <>
              <div className="sw-win-head">
                <div className="sw-win-meta">
                  <span className="sw-live-dot sw-live-dot-red" aria-hidden />
                  <span className="sw-win-patient">Emergency pattern check</span>
                </div>
                <span className="sw-chip sw-chip-neutral mono">deterministic · no model</span>
              </div>

              <div className="sw-win-body">
                <div className="sw-trigger-grid" role="group" aria-label="Six deterministic emergency triggers">
                  {RED_FLAGS.map((flag, idx) => {
                    const isSelected = idx === selectedFlag;
                    return (
                      <button
                        key={flag.id}
                        type="button"
                        className={`sw-trigger-pill${isSelected ? " is-selected" : ""}`}
                        onClick={() => setSelectedFlag(idx)}
                      >
                        <span className="kn sw-trigger-kn">{flag.kn}</span>
                        <span className="sw-trigger-en">{flag.en}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="sw-rule-trace">
                  <div className="sw-rule-trace-row">
                    <span className="mono sw-rule-key">{currentFlag.rule}</span>
                    <span className="sw-rule-arrow" aria-hidden>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12h14" />
                        <path d="m13 6 6 6-6 6" />
                      </svg>
                    </span>
                    <span className="sw-chip sw-chip-red">Red flag pinned</span>
                  </div>

                  <div className="sw-alert-banner">
                    <div className="sw-alert-icon" aria-hidden>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                        <path d="M8 12h2l1.5-3 2 6 1.5-3H17" />
                      </svg>
                    </div>
                    <div>
                      <div className="sw-alert-title">
                        Matched &ldquo;<span className="kn">{currentFlag.kn}</span>&rdquo; / &ldquo;{currentFlag.en.toLowerCase()}&rdquo;
                      </div>
                      <p className="sw-alert-sub">
                        Evaluated directly on Kannada and English word patterns. Never delegated to a language model.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="sw-win-foot">
                <span>Select any of the six triggers above to inspect the fixed rule match</span>
              </div>
            </>
          )}

          {active === 2 && (
            <>
              <div className="sw-win-head">
                <div className="sw-win-meta">
                  <span className={`sw-live-dot${confirmed ? "" : " sw-live-dot-amber"}`} aria-hidden />
                  <span className="sw-win-patient">Patient care-plan gate</span>
                </div>
                <span className={`sw-chip ${confirmed ? "sw-chip-teal" : "sw-chip-saffron"}`}>
                  {confirmed ? "Confirmed by patient" : "Send locked"}
                </span>
              </div>

              <div className="sw-win-body sw-consent-stack">
                {/* Step A: Read aloud in Kannada */}
                <div className="sw-plan-box">
                  <div className="sw-plan-top">
                    <div>
                      <div className="sw-plan-label">1 · Care plan read aloud in Kannada</div>
                      <p className="kn sw-plan-kn">
                        ಹಗುರವಾದ ಆಹಾರ ತಿನ್ನಿ. ಓಆರ್‌ಎಸ್ ಕುಡಿಯಿರಿ. ಮೂರು ದಿನದಲ್ಲಿ ಮತ್ತೆ ಬನ್ನಿ.
                      </p>
                      <p className="sw-plan-en">Eat light food · Drink ORS · Recheck in 3 days</p>
                    </div>
                    <button
                      type="button"
                      className={`sw-listen-btn${playingClip === "plan" ? " is-playing" : ""}`}
                      onClick={() =>
                        toggleClip("plan", "/demo/plan.mp3", () => setPlanHeard(true))
                      }
                    >
                      {playingClip === "plan" ? (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                          <rect x="6" y="5" width="4" height="14" rx="1" />
                          <rect x="14" y="5" width="4" height="14" rx="1" />
                        </svg>
                      ) : (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                          <path d="M8 5.5v13l11-6.5-11-6.5Z" />
                        </svg>
                      )}
                      <span className="kn">ಕೇಳು</span>
                      <span>· Play</span>
                    </button>
                  </div>
                </div>

                {/* Step B: Single-tap patient confirmation */}
                <div className="sw-confirm-row">
                  <div className="sw-confirm-copy">
                    <div className="sw-plan-label">2 · Single-tap confirmation</div>
                    <span className="sw-plan-en">No OTP, no six-digit code, no reading test</span>
                  </div>
                  <button
                    type="button"
                    className={`sw-patient-tap${confirmed ? " is-confirmed" : ""}`}
                    onClick={() => {
                      setPlanHeard(true);
                      setConfirmed(true);
                      toggleClip("confirm-voice", "/demo/seg-3.mp3");
                    }}
                  >
                    <span className="kn">ಹೌದು, ಇದು ನಾನು</span>
                    {confirmed && (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    )}
                  </button>
                </div>

                {/* Step C: Send action bar */}
                <div className={`sw-send-bar${confirmed ? " is-unlocked" : ""}${dispatched ? " is-sent" : ""}`}>
                  {!confirmed ? (
                    <div className="sw-send-locked">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <rect x="3" y="11" width="18" height="11" rx="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                      <span>Approve &amp; send locked until patient confirms{planHeard ? " (tap ಹೌದು, ಇದು ನಾನು)" : ""}</span>
                    </div>
                  ) : dispatched ? (
                    <div className="sw-send-done">
                      <span className="sw-send-check" aria-hidden>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                      </span>
                      <span>Kannada voice note &amp; pictogram card queued</span>
                      <button
                        type="button"
                        className="sw-reset-link"
                        onClick={() => {
                          stopAudio();
                          setConfirmed(false);
                          setDispatched(false);
                          setPlanHeard(false);
                        }}
                      >
                        Reset
                      </button>
                    </div>
                  ) : (
                    <div className="sw-send-ready">
                      <button
                        type="button"
                        className="sw-send-cta"
                        onClick={() => setDispatched(true)}
                      >
                        Approve and send to phone
                      </button>
                      <button
                        type="button"
                        className="sw-reset-link"
                        onClick={() => {
                          stopAudio();
                          setConfirmed(false);
                          setDispatched(false);
                        }}
                      >
                        Lock again
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Right: Clean editorial sequence tabs */}
      <div className="showcase-list" role="tablist" aria-label="How SwasthVaani works">
        {ITEMS.map((item, idx) => {
          const isActive = idx === active;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`showcase-item${isActive ? " active" : ""}`}
              onClick={() => switchTab(idx)}
            >
              <div className="showcase-item-top">
                <span className="mono showcase-step">{item.step}</span>
                <span className="showcase-eyebrow">{item.eyebrow}</span>
              </div>
              <div className="showcase-item-head">
                <span className="showcase-icon">{item.icon}</span>
                <span className="showcase-title">{item.title}</span>
              </div>
              {isActive ? (
                <p className="showcase-desc">{item.description}</p>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
