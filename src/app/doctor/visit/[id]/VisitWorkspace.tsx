"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  addFact,
  addSegment,
  acknowledgeRedFlag,
  approveAndSend,
  askQuestion,
  confirmPlan,
  deleteFact,
  resolveRedFlag,
  savePlan,
  updateFact,
} from "../../actions";
import { maskPhone, audioUrl } from "@/lib/format";

type Utterance = {
  id: string; seq: number; speaker: string; kind: string;
  transcript_original: string | null; transcript_en: string | null;
  confidence: number | null; audio_path: string | null;
};
type Fact = {
  id: string; label: string; value: string | null; source: string;
  confidence: number | null; doctor_edited: boolean; is_red_flag: boolean; utterance_id: string | null;
  amended_at: string | null; amended_by: string | null; amendment_reason: string | null;
  acknowledged_at: string | null; acknowledged_by: string | null; resolved_at: string | null;
};
type Question = { id: string; seq: number; question_kn: string; question_en: string | null; answer_yes_no: boolean | null };
type Medicine = { name: string; dose: string; times: string[]; days: number; pictogram?: string };
type Plan = {
  advice_en: string | null; advice_kn: string | null; warning_signs_kn: string | null;
  medicines: Medicine[]; recheck_days: number | null; confirmed_by_patient: boolean;
};
type Visit = {
  id: string; code: string; status: string; chief_complaint: string | null; started_at: string;
  patient_name: string; patient_code: string; phone: string; age: number | null;
  clinic_name: string; clinic_code: string;
};

const DEMO_LINES = [
  {
    kn: "ನನಗೆ ಹೊಟ್ಟೆ ನೋವು ಇದೆ, ಮೂರು ದಿನ ಆಯಿತು. ತಿಂದ ಮೇಲೆ ಜಾಸ್ತಿ ಆಗುತ್ತೆ. ಸಕ್ಕರೆ ಟ್ಯಾಬ್ಲೆಟ್ ತಗೊಳ್ತಿದ್ದೀನಿ.",
    en: "I have stomach pain, it has been three days. It gets worse after eating. I am taking sugar tablets.",
  },
  { kn: "ವಾಂತಿ ಆಗಿಲ್ಲ. ಜ್ವರ ಇಲ್ಲ.", en: "No vomiting. No fever." },
  { kn: "ಹೌದು, ಅರ್ಥ ಆಯಿತು.", en: "Yes, I understood." },
];

const NEXT_QUESTIONS = [
  { kn: "ನೀವು ಯಾವ ಔಷಧಿ ತಗೊಳ್ತಿದ್ದೀರಾ?", en: "Which medicines are you taking now?" },
  { kn: "ನೋವು ಎಷ್ಟು ತೀವ್ರ? ಹತ್ತರಲ್ಲಿ ಎಷ್ಟು?", en: "How severe is the pain, out of ten?" },
  { kn: "ಹಿಂದೆ ಇದೇ ರೀತಿ ಆಗಿತ್ತಾ?", en: "Has this happened before?" },
  { kn: "ಮನೆಯಲ್ಲಿ ಬೇರೆ ಯಾರಿಗೆ ಈ ಸಮಸ್ಯೆ ಇದೆಯಾ?", en: "Does anyone else at home have this?" },
];

export default function VisitWorkspace({
  visit, utterances, facts, questions, plan, delivery, justSent,
}: {
  visit: Visit; utterances: Utterance[]; facts: Fact[]; questions: Question[];
  plan: Plan | null; delivery: { status: string; sent_at: string | null } | null; justSent: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  const [recording, setRecording] = useState(false);
  const [audioPath, setAudioPath] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [kn, setKn] = useState("");
  const [en, setEn] = useState("");
  const [kind, setKind] = useState("complaint");
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  const [adviceEn, setAdviceEn] = useState(plan?.advice_en ?? "");
  const [adviceKn, setAdviceKn] = useState(plan?.advice_kn ?? "");
  const [warningKn, setWarningKn] = useState(plan?.warning_signs_kn ?? "");
  const [recheck, setRecheck] = useState(plan?.recheck_days ?? 3);

  const flags = facts.filter((f) => f.is_red_flag);
  const understood = facts.filter((f) => !f.is_red_flag);
  const needsConfirm = plan && !plan.confirmed_by_patient;

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunks.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: recorder.mimeType || "audio/webm" });
        setUploading(true);
        try {
          const res = await fetch(`/api/audio?visit=${encodeURIComponent(visit.id)}`, {
            method: "POST",
            headers: { "content-type": blob.type },
            body: blob,
          });
          const data = await res.json();
          if (data.path) setAudioPath(data.path);
        } finally {
          setUploading(false);
        }
      };
      recorder.start();
      mediaRef.current = recorder;
      setRecording(true);
    } catch {
      alert("The microphone is blocked. Allow it in the browser, or type the transcript below.");
    }
  }

  function stopRecording() {
    mediaRef.current?.stop();
    setRecording(false);
  }

  function saveSegment() {
    if (!kn.trim()) return;
    start(async () => {
      await addSegment(visit.id, { kn, en, kind, audioPath });
      setKn(""); setEn(""); setAudioPath(null); setKind("answer");
      router.refresh();
    });
  }

  function speakKannada() {
    if (!adviceKn.trim()) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const line = new SpeechSynthesisUtterance(adviceKn);
    line.lang = "kn-IN";
    line.rate = 0.85;
    const voice = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith("kn"));
    if (voice) line.voice = voice;
    synth.speak(line);
  }

  return (
    <main className="page">
      {/* ---------------- header ---------------- */}
      <div className="card visit-header" style={{ marginBottom: 20 }}>
        <div className="card-body">
          <div className="row-between" style={{ alignItems: "flex-start" }}>
            <div>
              <div className="eyebrow">{visit.clinic_name} · {visit.clinic_code}</div>
              <h1 style={{ marginTop: 6 }}>{visit.patient_name}</h1>
              <div className="row small muted" style={{ marginTop: 6, flexWrap: "wrap" }}>
                {visit.age ? <span>{visit.age} years</span> : null}
                <span className="sep">·</span>
                <span className="mono">{visit.patient_code}</span>
                <span className="sep">·</span>
                <span className="mono">{maskPhone(visit.phone)}</span>
                <span className="sep">·</span>
                <span className="mono">{visit.code}</span>
              </div>
            </div>
            <div className="stack" style={{ alignItems: "flex-end", gap: 8 }}>
              <span className={`chip ${visit.status === "sent" ? "chip-green" : "chip-teal"}`}>{visit.status}</span>
              <span className="tiny muted">
                {utterances.length} segments · {understood.length} facts
              </span>
            </div>
          </div>
        </div>
      </div>

      {flags.length > 0 ? (
        <div className="banner banner-red" style={{ marginBottom: 20, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <strong>Red flag detected. See this patient now.</strong>
            {flags.map((f) => (
              <span key={f.id} className="chip chip-red" style={{ marginRight: 6, marginTop: 6 }}>
                {f.value}
                {f.acknowledged_at ? <span style={{ marginLeft: 4, opacity: 0.7 }}>seen</span> : null}
                {f.resolved_at ? <span style={{ marginLeft: 4, opacity: 0.7 }}>resolved</span> : null}
              </span>
            ))}
            <p className="tiny" style={{ marginTop: 6 }}>
              Raised by a fixed rule on the transcript, not by a model. It stays up even if the transcript is poor.
            </p>
          </div>
          <div className="row" style={{ gap: 6, flexShrink: 0 }}>
            {flags.some((f) => !f.acknowledged_at) ? (
              <button
                className="btn btn-sm"
                disabled={pending}
                aria-label="Acknowledge red flags"
                onClick={() => start(async () => {
                  for (const f of flags.filter((x) => !x.acknowledged_at)) {
                    await acknowledgeRedFlag(f.id, visit.id);
                  }
                  router.refresh();
                })}
              >
                I have seen this
              </button>
            ) : null}
            {flags.some((f) => f.acknowledged_at && !f.resolved_at) ? (
              <button
                className="btn btn-sm btn-primary"
                disabled={pending}
                aria-label="Resolve red flags"
                onClick={() => start(async () => {
                  for (const f of flags.filter((x) => x.acknowledged_at && !x.resolved_at)) {
                    await resolveRedFlag(f.id, visit.id);
                  }
                  router.refresh();
                })}
              >
                Resolved
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {justSent ? (
        <div className="banner banner-teal" style={{ marginBottom: 20 }}>
          <div>
            <strong>Plan sent.</strong>
            The Kannada voice note and the pictogram card are queued for her Telegram. This is also shown in the preview.
          </div>
        </div>
      ) : null}

      <div className="grid-2">
        {/* ---------------- workspace ---------------- */}
        <div className="stack" style={{ gap: 20 }}>
          {/* segments */}
          <section className="card">
            <div className="card-head">
              <h2>What she said</h2>
              <span style={{ flex: 1 }} />
              <span className="chip">{utterances.length} recorded</span>
            </div>
            <div className="card-body">
              {utterances.length === 0 ? (
                <div className="empty" style={{ marginBottom: 14 }}>
                  Nothing recorded yet. Press record and hand her the device.
                </div>
              ) : (
                <div style={{ marginBottom: 16 }}>
                  {utterances.map((u) => (
                    <div key={u.id} className="segment">
                      <div className="row-between" style={{ marginBottom: 6 }}>
                        <div className="row" style={{ gap: 6 }}>
                          <span className="chip">{u.seq}</span>
                          <span className="tiny muted">{u.kind}</span>
                          {u.confidence !== null && u.confidence < 0.85 ? (
                            <span className="chip chip-saffron">low confidence, check this</span>
                          ) : null}
                        </div>
                        {u.audio_path ? (
                          <audio controls preload="none" src={audioUrl(u.audio_path)} style={{ height: 28 }} />
                        ) : (
                          <span className="tiny muted">no audio kept</span>
                        )}
                      </div>
                      <p className="kn segment-kn">{u.transcript_original}</p>
                      <p className="segment-en" style={{ marginTop: 4 }}>{u.transcript_en}</p>
                    </div>
                  ))}
                </div>
              )}

              <hr className="rule" style={{ margin: "16px 0" }} />

              <div className="stack">
                <div className="row-between">
                  <span className="small strong">Add a segment</span>
                  <span className="tiny muted">One speaker turn per recording</span>
                </div>

                <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                  <button type="button" className={`btn ${recording ? "btn-danger" : ""}`} onClick={recording ? stopRecording : startRecording}>
                    {recording ? "Stop recording" : "Record her answer"}
                  </button>
                  {uploading ? <span className="tiny muted">uploading audio</span> : null}
                  {audioPath ? <span className="chip chip-green">audio saved</span> : null}
                  <span style={{ flex: 1 }} />
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                    style={{ width: "auto" }}
                    aria-label="Segment kind"
                  >
                    <option value="complaint">complaint</option>
                    <option value="answer">answer</option>
                    <option value="followup">follow-up</option>
                    <option value="confirmation">confirmation</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="kn">Kannada, her exact words</label>
                  <textarea id="kn" value={kn} onChange={(e) => setKn(e.target.value)} className="kn" placeholder="ನನಗೆ ಹೊಟ್ಟೆ ನೋವು ಇದೆ" />
                </div>
                <div className="field">
                  <label htmlFor="en">Working English</label>
                  <textarea id="en" value={en} onChange={(e) => setEn(e.target.value)} placeholder="I have stomach pain" />
                </div>

                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  <span className="tiny muted">Demo script:</span>
                  {DEMO_LINES.map((line, i) => (
                    <button
                      key={i}
                      type="button"
                      className="btn btn-sm"
                      onClick={() => { setKn(line.kn); setEn(line.en); }}
                    >
                      line {i + 1}
                    </button>
                  ))}
                </div>

                <button type="button" className="btn btn-primary" onClick={saveSegment} disabled={pending || !kn.trim()}>
                  Save segment and extract
                </button>
                <p className="hint">
                  Speech to text is not configured, so the transcript is typed or chosen. Set WHISPER_URL to run it locally.
                </p>
              </div>
            </div>
          </section>

          {/* facts */}
          <section className="card">
            <div className="card-head">
              <h2>What was recorded</h2>
              <span style={{ flex: 1 }} />
              <span className="chip chip-teal">{understood.length}</span>
            </div>
            <div>
              {understood.length === 0 ? (
                <div className="card-body">
                  <div className="empty">Nothing extracted yet.</div>
                </div>
              ) : (
                understood.map((f) => (
                  <div key={f.id} className="fact">
                    <div className="fact-label">{f.label.replace(/_/g, " ")}</div>
                    <div>
                      {editing === f.id ? (
                        <div className="row">
                          <input value={editValue} onChange={(e) => setEditValue(e.target.value)} autoFocus />
                          <button
                            className="btn btn-sm btn-primary"
                            disabled={pending}
                            onClick={() =>
                              start(async () => {
                                await updateFact(f.id, visit.id, editValue);
                                setEditing(null);
                                router.refresh();
                              })
                            }
                          >
                            Save
                          </button>
                          <button className="btn btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                        </div>
                      ) : (
                        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                          <span className="fact-value">{f.value}</span>
                          <span className={`chip ${f.source === "inferred" ? "chip-saffron" : f.source === "doctor" ? "chip-teal" : ""}`}>
                            {f.source === "patient" ? "heard" : f.source}
                          </span>
                          {f.doctor_edited ? <span className="chip chip-green">edited</span> : null}
                          {f.amended_at ? (
                            <span className="chip chip-saffron">amended</span>
                          ) : null}
                        </div>
                      )}
                    </div>
                    <div className="fact-tools">
                      {f.utterance_id ? (
                        <ReplayButton utteranceId={f.utterance_id} utterances={utterances} />
                      ) : null}
                      <button
                        className="iconbtn"
                        title="Edit"
                        aria-label="Edit fact"
                        onClick={() => { setEditing(f.id); setEditValue(f.value ?? ""); }}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                      </button>
                      <button
                        className="iconbtn"
                        title="Delete"
                        aria-label="Delete fact"
                        onClick={() => start(async () => { await deleteFact(f.id, visit.id); router.refresh(); })}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></svg>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="card-body" style={{ borderTop: "1px solid var(--line)" }}>
              <form
                className="row"
                style={{ gap: 8 }}
                action={(formData) => {
                  const label = String(formData.get("label") || "");
                  const value = String(formData.get("value") || "");
                  start(async () => { await addFact(visit.id, label, value); router.refresh(); });
                }}
              >
                <input name="label" placeholder="label, e.g. allergy" style={{ maxWidth: 170 }} />
                <input name="value" placeholder="what she said" />
                <button className="btn btn-sm" type="submit" disabled={pending}>Add</button>
              </form>
            </div>
          </section>

          {/* questions */}
          <section className="card">
            <div className="card-head">
              <h2>Follow up</h2>
              <span style={{ flex: 1 }} />
              <span className="chip">{questions.length}</span>
            </div>
            <div className="card-body stack">
              {questions.length === 0 ? (
                <p className="small muted">No questions asked yet.</p>
              ) : (
                questions.map((q) => (
                  <div key={q.id} className="row-between">
                    <div>
                      <div className="kn small">{q.question_kn}</div>
                      <div className="tiny muted">{q.question_en}</div>
                    </div>
                    <span className={`chip ${q.answer_yes_no === null ? "" : q.answer_yes_no ? "chip-green" : "chip-red"}`}>
                      {q.answer_yes_no === null ? "unanswered" : q.answer_yes_no ? "yes" : "no"}
                    </span>
                  </div>
                ))
              )}
              <button
                className="btn btn-sm"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const next = NEXT_QUESTIONS[questions.length % NEXT_QUESTIONS.length];
                    await askQuestion(visit.id, next.kn, next.en);
                    router.refresh();
                  })
                }
              >
                Ask the next question
              </button>
            </div>
          </section>

          {/* plan */}
          <section className="card">
            <div className="card-head">
              <h2>The plan</h2>
              <span style={{ flex: 1 }} />
              {plan?.confirmed_by_patient ? <span className="chip chip-green">she confirmed</span> : null}
            </div>
            <div className="card-body stack">
              <div className="field">
                <label htmlFor="adviceEn">Advice, English</label>
                <textarea id="adviceEn" value={adviceEn} onChange={(e) => setAdviceEn(e.target.value)}
                  placeholder="Light food, ORS, come back in three days if the pain continues." />
              </div>
              <div className="field">
                <label htmlFor="adviceKn">Advice, Kannada, spoken to her</label>
                <textarea id="adviceKn" value={adviceKn} onChange={(e) => setAdviceKn(e.target.value)} className="kn"
                  placeholder="ಹಗುರವಾದ ಆಹಾರ ತಿನ್ನಿ. ಓಆರ್‌ಎಸ್ ಕುಡಿಯಿರಿ." />
              </div>
              <div className="field">
                <label htmlFor="warning">Warning signs, Kannada</label>
                <input id="warning" value={warningKn} onChange={(e) => setWarningKn(e.target.value)} className="kn"
                  placeholder="ತೀವ್ರ ನೋವು, ರಕ್ತ ವಾಂತಿ, ಪ್ರಜ್ಞೆ ತಪ್ಪಿದರೆ ತಕ್ಷಣ ಬನ್ನಿ." />
              </div>
              <div className="row" style={{ gap: 12 }}>
                <div className="field" style={{ maxWidth: 160 }}>
                  <label htmlFor="recheck">Recheck in days</label>
                  <input id="recheck" type="number" min={0} max={60} value={recheck}
                    onChange={(e) => setRecheck(Number(e.target.value))} />
                </div>
                <button
                  className="btn"
                  style={{ alignSelf: "flex-end" }}
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      await savePlan(visit.id, { adviceEn, adviceKn, warningKn, recheckDays: recheck });
                      router.refresh();
                    })
                  }
                >
                  Save plan
                </button>
              </div>

              <hr className="rule" />

              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                <button className="btn" onClick={speakKannada} disabled={!adviceKn.trim()}>
                  Play it in Kannada
                </button>
                <button
                  className="btn"
                  disabled={pending || !plan || plan.confirmed_by_patient}
                  onClick={() => start(async () => { await confirmPlan(visit.id); router.refresh(); })}
                >
                  {plan?.confirmed_by_patient ? "Patient confirmed" : "She confirmed by voice"}
                </button>
                <span style={{ flex: 1 }} />
                <button
                  className="btn btn-primary"
                  disabled={pending || needsConfirm === true || visit.status === "sent"}
                  onClick={() => start(async () => { await approveAndSend(visit.id); router.refresh(); })}
                >
                  {visit.status === "sent" ? "Already sent" : "Approve and send"}
                </button>
              </div>
              <p className="hint">
                The send button stays locked until the plan exists and she has confirmed it.
              </p>
            </div>
          </section>
        </div>

        {/* ---------------- preview ---------------- */}
        <div className="stack preview-sticky" style={{ gap: 12 }}>
          <div className="row-between">
            <div className="eyebrow">What reaches her phone</div>
            <span className={`chip ${delivery ? "chip-green" : ""}`}>
              {delivery ? delivery.status : "not sent"}
            </span>
          </div>

          <div className="phone">
            <div className="phone-top">
              <div className="phone-avatar">ಸ</div>
              <div>
                <div className="small strong">SwasthVaani</div>
                <div className="tiny" style={{ opacity: 0.75 }}>{visit.clinic_code}</div>
              </div>
            </div>
            <div className="phone-body">
              <div className="bubble">
                <div className="kn small">ನಮಸ್ಕಾರ {visit.patient_name} ಅವರೇ</div>
                <div className="tiny muted" style={{ marginTop: 2 }}>ಇಂದಿನ ಭೇಟಿಯ ವಿವರ</div>
              </div>

              <div className="bubble">
                <div className="voice-note">
                  <span style={{ fontSize: 15 }}>▶</span>
                  <div className="voice-bars">
                    {[8, 14, 20, 12, 18, 9, 16, 11, 19, 7, 13, 17].map((h, i) => (
                      <i key={i} style={{ height: h }} />
                    ))}
                  </div>
                  <span className="tiny muted">0:38</span>
                </div>
                <div className="bubble-time">ಕನ್ನಡ ಧ್ವನಿ ಸಂದೇಶ</div>
              </div>

              {(plan?.medicines ?? []).map((m, i) => (
                <div className="med-card" key={i}>
                  <div className="picto">{m.pictogram === "sachet" ? "◍" : "◉"}</div>
                  <div>
                    <div className="small strong">{m.name}</div>
                    <div className="tiny muted">{m.dose}</div>
                    <div className="tiny muted">{m.times.join(", ")} · {m.days} days</div>
                  </div>
                </div>
              ))}

              {warningKn ? (
                <div className="bubble" style={{ borderLeft: "3px solid var(--red)" }}>
                  <div className="kn small">{warningKn}</div>
                  <div className="bubble-time">ಎಚ್ಚರಿಕೆ</div>
                </div>
              ) : null}

              <div className="bubble bubble-out" style={{ padding: 0, overflow: "hidden" }}>
                <div style={{ background: "#0d5b52", color: "#fff", padding: "10px 12px", textAlign: "center" }}>
                  <div className="kn small">ಹೌದು, ಇದು ನಾನು</div>
                  <div className="tiny" style={{ opacity: 0.8 }}>tap to confirm this number</div>
                </div>
              </div>

              <div className="tiny muted" style={{ textAlign: "center", marginTop: "auto" }}>
                Support: quote <span className="mono">{visit.patient_code}</span>
              </div>
            </div>
          </div>

          {plan?.recheck_days ? (
            <div className="card card-pad">
              <div className="eyebrow">Reminder scheduled</div>
              <p className="small" style={{ marginTop: 4 }}>
                A Kannada reminder goes out in <strong>{plan.recheck_days} days</strong>, and only if the clinic has not
                already closed the visit.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}

function ReplayButton({ utteranceId, utterances }: { utteranceId: string; utterances: Utterance[] }) {
  const [playing, setPlaying] = useState(false);
  const source = utterances.find((u) => u.id === utteranceId);

  if (!source?.audio_path) return null;

  return (
    <button
      className="iconbtn"
      title="Replay her voice"
      aria-label="Replay her voice"
      onClick={() => {
        const audio = new Audio(audioUrl(source.audio_path!));
        setPlaying(true);
        audio.onended = () => setPlaying(false);
        audio.play();
      }}
    >
      {playing ? (
        <svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" /><rect x="14" y="5" width="4" height="14" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
      )}
    </button>
  );
}
