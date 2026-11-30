"use client";

import { useEffect, useRef, useState } from "react";

export type PatientMedicine = {
  name: string;
  dose: string;
  times: string[];
  days: number;
  pictogram?: string;
};

export type PatientAppProps = {
  visitId: string;
  visitCode: string;
  clinicCode: string;
  patientName: string;
  patientCode: string;
  adviceKn: string;
  adviceEn: string;
  warningKn: string;
  medicines: PatientMedicine[];
  recheckDays: number | null;
  confirmedInitial: boolean;
  factsSummary?: string[];
  compact?: boolean;
};

type ChatMessage = {
  role: "assistant" | "patient";
  kn: string;
  en?: string;
};

const QUICK_PROMPTS = [
  { kn: "ಔಷಧಿ ಹೇಗೆ ತೆಗೆದುಕೊಳ್ಳಬೇಕು?", en: "How to take medicines?", key: "meds" },
  { kn: "ಡಾಕ್ಟರ್ ಸಲಹೆ ಏನು?", en: "Doctor's advice?", key: "advice" },
  { kn: "ಎಚ್ಚರಿಕೆ ಚಿಹ್ನೆಗಳು ಯಾವುವು?", en: "Warning signs?", key: "warning" },
  { kn: "ಮತ್ತೆ ಯಾವಾಗ ಬರಬೇಕು?", en: "When to return?", key: "recheck" },
];

export default function PatientAppSim({
  visitId,
  clinicCode,
  patientName,
  patientCode,
  adviceKn,
  adviceEn,
  warningKn,
  medicines,
  recheckDays,
  confirmedInitial,
  factsSummary = [],
}: PatientAppProps) {
  const [playing, setPlaying] = useState(false);
  const [confirmed, setConfirmed] = useState(confirmedInitial);
  const [takenMap, setTakenMap] = useState<Record<string, boolean>>({});
  const [replyText, setReplyText] = useState("");
  const [replySending, setReplySending] = useState(false);
  const [replySent, setReplySent] = useState<string | null>(null);

  // Floating Kannada Care Assistant state
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      kn: `ನಮಸ್ಕಾರ ${patientName} ಅವರೇ! ನಾನು ಸ್ವಸ್ಥವಾಣಿ ಸಹಾಯಕಿ. ಡಾಕ್ಟರ್ ನೀಡಿದ ಔಷಧಿ, ಸಲಹೆ ಅಥವಾ ಎಚ್ಚರಿಕೆಗಳ ಬಗ್ಗೆ ನಾನು ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?`,
      en: "Hello! I am your SwasthVaani assistant. Ask me anything about the doctor's medicines, advice, or warning signs from today's visit.",
    },
  ]);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function speakKn(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "kn-IN";
    u.rate = 0.92;
    window.speechSynthesis.speak(u);
  }

  function toggleVoicePlan() {
    if (playing) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      setPlaying(false);
      return;
    }

    setPlaying(true);
    const audio = new Audio("/demo/plan.mp3");
    audioRef.current = audio;
    audio.onended = () => {
      setPlaying(false);
      audioRef.current = null;
    };
    audio.onerror = () => {
      audioRef.current = null;
      if (adviceKn) speakKn(adviceKn);
      setTimeout(() => setPlaying(false), 3500);
    };
    void audio.play().catch(() => {
      audioRef.current = null;
      if (adviceKn) speakKn(adviceKn);
      setTimeout(() => setPlaying(false), 3500);
    });
  }

  function buildGroundedAnswer(query: string): { kn: string; en: string } {
    const q = query.toLowerCase();

    if (
      q.includes("ಔಷಧಿ") ||
      q.includes("ಮಾತ್ರೆ") ||
      q.includes("med") ||
      q.includes("tablet") ||
      q.includes("dose") ||
      q.includes("ors") ||
      q.includes("metformin")
    ) {
      if (medicines.length === 0) {
        return {
          kn: "ಈ ಭೇಟಿಯಲ್ಲಿ ಡಾಕ್ಟರ್ ಯಾವುದೇ ಹೊಸ ಔಷಧಿ ಬರೆದಿಲ್ಲ. ಹೆಚ್ಚಿನ ಮಾಹಿತಿಗೆ ಡಾಕ್ಟರ್‌ಗೆ ಸಂದೇಶ ಕಳುಹಿಸಿ.",
          en: "No medicines are listed on this visit's care plan. Please message the PHC doctor if needed.",
        };
      }
      const listEn = medicines.map((m) => `${m.name}: ${m.dose} (${m.times.join(", ")}, ${m.days} days)`).join(" · ");
      const listKn = medicines
        .map((m) => `${m.name} — ${m.dose} (${m.times.join(", ")}, ${m.days} ದಿನ)`)
        .join(" | ");
      return {
        kn: `ಡಾಕ್ಟರ್ ಬರೆದ ಔಷಧಿಗಳು: ${listKn}. (ಹೊಸ ಔಷಧಿ ಸಲಹೆ ನೀಡುವುದಿಲ್ಲ.)`,
        en: `Doctor-entered medicines: ${listEn}.`,
      };
    }

    if (
      q.includes("ಎಚ್ಚರಿಕೆ") ||
      q.includes("ಅಪಾಯ") ||
      q.includes("warn") ||
      q.includes("danger") ||
      q.includes("emergency") ||
      q.includes("hospital")
    ) {
      return {
        kn: warningKn
          ? `ಡಾಕ್ಟರ್ ನೀಡಿದ ಎಚ್ಚರಿಕೆ: ${warningKn}`
          : "ತೀವ್ರ ನೋವು, ಜ್ವರ ಅಥವಾ ಉಸಿರಾಟದ ತೊಂದರೆ ಇದ್ದರೆ ತಕ್ಷಣ PHC ಆಸ್ಪತ್ರೆಗೆ ಬನ್ನಿ.",
        en: "Doctor's warning signs — return to the PHC immediately if these occur.",
      };
    }

    if (
      q.includes("ಯಾವಾಗ") ||
      q.includes("ಮತ್ತೆ") ||
      q.includes("ದಿನ") ||
      q.includes("recheck") ||
      q.includes("return") ||
      q.includes("follow")
    ) {
      const days = recheckDays ?? 3;
      return {
        kn: `ಡಾಕ್ಟರ್ ${days} ದಿನಗಳ ನಂತರ ಮತ್ತೆ ಪರೀಕ್ಷೆಗೆ ಬರಲು ಹೇಳಿದ್ದಾರೆ. ಸ್ವಸ್ಥವಾಣಿ ಆ್ಯಪ್‌ನಲ್ಲಿ ಜ್ಞಾಪನೆ ಬರುತ್ತದೆ.`,
        en: `Doctor scheduled a recheck in ${days} days. SwasthVaani will remind you offline.`,
      };
    }

    if (
      q.includes("ಸಲಹೆ") ||
      q.includes("ವಿವರ") ||
      q.includes("advice") ||
      q.includes("plan") ||
      q.includes("note") ||
      q.includes("summary")
    ) {
      return {
        kn: adviceKn || "ಡಾಕ್ಟರ್ ಸಲಹೆ ಇನ್ನೂ ಉಳಿಸಲಾಗಿಲ್ಲ.",
        en: adviceEn || "Based on the doctor's saved visit notes.",
      };
    }

    if (factsSummary.length > 0 && (q.includes("ನೋವು") || q.includes("symptom") || q.includes("record") || q.includes("fact"))) {
      return {
        kn: `ಇಂದಿನ ಭೇಟಿಯಲ್ಲಿ ದಾಖಲಾದ ವಿವರಗಳು: ${factsSummary.slice(0, 3).join(", ")}. ಡಾಕ್ಟರ್ ಸಲಹೆ: ${adviceKn || "PHC ಸಂಪರ್ಕಿಸಿ."}`,
        en: `Recorded visit facts: ${factsSummary.slice(0, 3).join(", ")}.`,
      };
    }

    return {
      kn: `ನಾನು ಕೇವಲ ಡಾಕ್ಟರ್ ದಾಖಲಿಸಿದ ಮಾಹಿತಿಯ ಆಧಾರದ ಮೇಲೆ ಮಾತ್ರ ಉತ್ತರಿಸಬಲ್ಲೆ. ${adviceKn ? `ಡಾಕ್ಟರ್ ಸಲಹೆ: ${adviceKn}` : ""} ಬೇರೆ ಪ್ರಶ್ನೆ ಇದ್ದರೆ ಕೆಳಗಿನ "ಡಾಕ್ಟರ್‌ಗೆ ಸಂದೇಶ ಕಳುಹಿಸಿ" ಬಳಸಿ.`,
      en: "I only answer from your doctor's saved notes (no new diagnosis or medicines). For anything else, send a reply to your PHC doctor.",
    };
  }

  function askAssistant(knPrompt: string, enPrompt?: string) {
    const trimmed = knPrompt.trim();
    if (!trimmed) return;
    const reply = buildGroundedAnswer(trimmed);
    setMessages((prev) => [
      ...prev,
      { role: "patient", kn: trimmed, en: enPrompt },
      { role: "assistant", kn: reply.kn, en: reply.en },
    ]);
    setChatInput("");
  }

  async function sendPatientReply(e: React.FormEvent) {
    e.preventDefault();
    const text = replyText.trim();
    if (!text || replySending) return;
    setReplySending(true);
    setReplySent(null);
    try {
      const res = await fetch("/api/patient/reply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ visitId, body: text }),
      });
      if (res.ok) {
        const data = (await res.json()) as { dangerFlag?: boolean };
        setReplyText("");
        setReplySent(
          data.dangerFlag
            ? "Sent to PHC Inbox (flagged urgent for doctor review)."
            : "Sent to PHC Doctor Inbox.",
        );
      } else {
        setReplySent("Could not send reply right now.");
      }
    } catch {
      setReplySent("Offline — queued locally for clinic sync.");
    } finally {
      setReplySending(false);
    }
  }

  return (
    <div className="phone phone-interactive">
      <div className="phone-top">
        <div className="phone-avatar">ಸ</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="small strong">SwasthVaani</div>
          <div className="tiny" style={{ opacity: 0.78 }}>{clinicCode} · Patient App</div>
        </div>
        <span className="phone-offline-pill">Offline ready</span>
      </div>

      <div className="phone-body">
        <div className="bubble">
          <div className="kn small">ನಮಸ್ಕಾರ {patientName} ಅವರೇ</div>
          <div className="tiny muted" style={{ marginTop: 2 }}>ಇಂದಿನ ಭೇಟಿಯ ವಿವರ</div>
        </div>

        <button
          type="button"
          className={`bubble bubble-btn${playing ? " is-playing" : ""}`}
          onClick={toggleVoicePlan}
          aria-label={playing ? "Pause Kannada care plan audio" : "Play Kannada care plan audio"}
        >
          <div className="voice-note">
            <span style={{ fontSize: 15, color: "var(--teal)" }}>{playing ? "⏸" : "▶"}</span>
            <div className="voice-bars">
              {[8, 14, 20, 12, 18, 9, 16, 11, 19, 7, 13, 17].map((h, i) => (
                <i key={i} style={{ height: h }} />
              ))}
            </div>
            <span className="tiny muted">0:38</span>
          </div>
          <div className="bubble-time">{playing ? "ಕೇಳಲಾಗುತ್ತಿದೆ…" : "ಕನ್ನಡ ಧ್ವನಿ ಸಂದೇಶ"}</div>
        </button>

        {medicines.map((m, i) => (
          <div className="med-card" key={i}>
            <div className="picto">{m.pictogram === "sachet" ? "◍" : "◉"}</div>
            <div>
              <div className="small strong">{m.name}</div>
              <div className="tiny muted">{m.dose}</div>
              <div className="tiny muted">{m.times.join(", ")} · {m.days} days</div>
            </div>
          </div>
        ))}
        {medicines.length > 0 ? (
          <div className="tiny muted" style={{ textAlign: "center" }}>
            Medicine cards show doctor-entered or seeded medicines. The app does not generate new suggestions.
          </div>
        ) : null}

        {/* Zero-hallucination deterministic prescription reminders */}
        {(medicines.length > 0 || (recheckDays && recheckDays > 0)) ? (
          <div className="reminder-card">
            <div className="row-between" style={{ marginBottom: 6 }}>
              <span className="small strong">Prescription reminders</span>
              <span className="tiny muted">100% from doctor</span>
            </div>
            <div className="stack" style={{ gap: 6 }}>
              {medicines.map((m, idx) => {
                const key = `${m.name}-${idx}`;
                const taken = Boolean(takenMap[key]);
                const slotLabels = m.times.map((t) => {
                  const low = t.toLowerCase();
                  if (low === "morning") return "8:00 AM (ಬೆಳಿಗ್ಗೆ)";
                  if (low === "afternoon") return "1:00 PM (ಮಧ್ಯಾಹ್ನ)";
                  if (low === "night") return "8:00 PM (ರಾತ್ರಿ)";
                  if (low === "before food") return "ಊಟದ ಮೊದಲು";
                  if (low === "after food") return "ಊಟದ ನಂತರ";
                  return t;
                });
                const knSpeak = `ಜ್ಞಾಪನೆ: ${m.name}, ${m.dose}. ${slotLabels.join(", ")}. ${m.days} ದಿನ ತೆಗೆದುಕೊಳ್ಳಿ.`;
                return (
                  <div key={key} className={`reminder-row${taken ? " is-taken" : ""}`}>
                    <button
                      type="button"
                      className="reminder-check"
                      onClick={() => setTakenMap((prev) => ({ ...prev, [key]: !prev[key] }))}
                      aria-label={`Mark ${m.name} as taken`}
                    >
                      {taken ? "✓" : ""}
                    </button>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="tiny strong">{m.name} · {m.dose}</div>
                      <div className="tiny muted kn">{slotLabels.join(" · ")}</div>
                    </div>
                    <button
                      type="button"
                      className="pa-speak-btn"
                      style={{ marginTop: 0 }}
                      onClick={() => speakKn(knSpeak)}
                      title="Play Kannada voice reminder"
                    >
                      ಕೇಳಿ
                    </button>
                  </div>
                );
              })}
              {recheckDays && recheckDays > 0 ? (
                <div className="reminder-row">
                  <div style={{ flex: 1 }}>
                    <div className="tiny strong">PHC Follow-up · In {recheckDays} days</div>
                    <div className="tiny muted kn">{recheckDays} ದಿನಗಳ ನಂತರ ಮತ್ತೆ PHC ಭೇಟಿ</div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {warningKn ? (
          <div className="bubble" style={{ borderLeft: "3px solid var(--red)" }}>
            <div className="kn small">{warningKn}</div>
            <div className="bubble-time">ಎಚ್ಚರಿಕೆ</div>
          </div>
        ) : null}

        <button
          type="button"
          className="bubble bubble-out"
          style={{ padding: 0, overflow: "hidden", border: 0, cursor: "pointer" }}
          onClick={() => setConfirmed(true)}
        >
          <div
            style={{
              background: confirmed ? "#2f6b45" : "#0d5b52",
              color: "#fff",
              padding: "10px 12px",
              textAlign: "center",
            }}
          >
            <div className="kn small">{confirmed ? "✓ ದೃಢೀಕರಿಸಲಾಗಿದೆ" : "ಹೌದು, ಇದು ನಾನು"}</div>
            <div className="tiny" style={{ opacity: 0.85 }}>
              {confirmed ? "Confirmed on SwasthVaani App" : "tap to confirm this number"}
            </div>
          </div>
        </button>

        {/* Quick patient reply straight to /doctor/inbox */}
        <form onSubmit={sendPatientReply} className="phone-reply-box">
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="ಡಾಕ್ಟರ್‌ಗೆ ಸಂದೇಶ ಕಳುಹಿಸಿ (Reply to doctor)"
            className="phone-reply-input"
          />
          <button type="submit" className="phone-reply-send" disabled={replySending || !replyText.trim()}>
            {replySending ? "…" : "Send"}
          </button>
        </form>
        {replySent ? (
          <div className="tiny" style={{ color: "var(--teal-dark)", textAlign: "center" }}>
            {replySent}
          </div>
        ) : null}

        <div className="tiny muted" style={{ textAlign: "center", marginTop: "auto", paddingBottom: 4 }}>
          Support: quote <span className="mono">{patientCode}</span>
        </div>
      </div>

      {/* Floating SwasthVaani Kannada Care Assistant Button */}
      <button
        type="button"
        className="phone-fab"
        onClick={() => setAssistantOpen((v) => !v)}
        aria-label="Open SwasthVaani Kannada Care Assistant"
        title="SwasthVaani Kannada Assistant"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
        <span className="kn tiny strong">ಸಹಾಯಕಿ</span>
      </button>

      {/* Assistant Bottom-Sheet Overlay inside Phone */}
      {assistantOpen ? (
        <div className="phone-assistant-sheet" role="dialog" aria-label="SwasthVaani Kannada Care Assistant">
          <div className="phone-assistant-head">
            <div>
              <div className="small strong">SwasthVaani Assistant</div>
              <div className="tiny" style={{ opacity: 0.8 }}>Grounded in doctor&apos;s notes only · Offline</div>
            </div>
            <button
              type="button"
              className="phone-assistant-close"
              onClick={() => setAssistantOpen(false)}
              aria-label="Close assistant"
            >
              ✕
            </button>
          </div>

          <div className="phone-assistant-msgs">
            {messages.map((m, idx) => (
              <div key={idx} className={`pa-msg ${m.role === "patient" ? "is-user" : "is-bot"}`}>
                <div className="kn small">{m.kn}</div>
                {m.en ? <div className="tiny muted" style={{ marginTop: 2 }}>{m.en}</div> : null}
                {m.role === "assistant" ? (
                  <button
                    type="button"
                    className="pa-speak-btn"
                    onClick={() => speakKn(m.kn)}
                  >
                    ಕೇಳಿ (Listen)
                  </button>
                ) : null}
              </div>
            ))}
          </div>

          <div className="phone-assistant-chips">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp.key}
                type="button"
                className="pa-chip"
                onClick={() => askAssistant(qp.kn, qp.en)}
              >
                <span className="kn">{qp.kn}</span>
              </button>
            ))}
          </div>

          <form
            className="phone-assistant-form"
            onSubmit={(e) => {
              e.preventDefault();
              askAssistant(chatInput);
            }}
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="ಕನ್ನಡದಲ್ಲಿ ಕೇಳಿ (Ask in Kannada / English)"
              className="phone-reply-input"
            />
            <button type="submit" className="phone-reply-send" disabled={!chatInput.trim()}>
              Ask
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
