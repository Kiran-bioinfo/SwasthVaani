"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PageFoot from "@/components/PageFoot";
import PatientAppSim from "@/components/PatientAppSim";
import {
  addFact,
  addSegment,
  acknowledgeRedFlag,
  answerQuestion,
  approveAndSend,
  askQuestion,
  confirmPlan,
  deleteFact,
  deleteSegment,
  resolveRedFlag,
  savePlan,
  updateFact,
} from "../../actions";
import { maskPhone, audioUrl } from "@/lib/format";
import { canEditCarePlan, canSendCarePlan } from "@/lib/invariants";
import { fallbackKannadaToEnglish } from "@/lib/extractor";

type Utterance = {
  id: string; seq: number; speaker: string; kind: string;
  transcript_original: string | null; transcript_en: string | null;
  confidence: number | null; audio_path: string | null;
};
type Fact = {
  id: string; label: string; value: string | null; source: string;
  confidence: number | null; doctor_edited: boolean; is_red_flag: boolean; utterance_id: string | null;
  amended_of: string | null; amended_at: string | null; amended_by: string | null; amendment_reason: string | null;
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
  const [step, setStep] = useState<"record" | "review" | "plan">("record");

  const [recording, setRecording] = useState(false);
  const [audioPath, setAudioPath] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeSeconds, setTranscribeSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [audioWarning, setAudioWarning] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<{
    seq: number;
    extractedCount: number;
    redFlagCount: number;
    en: string;
  } | null>(null);
  const [customQuestionEn, setCustomQuestionEn] = useState("");
  const [kn, setKn] = useState("");
  const [en, setEn] = useState("");
  const [kind, setKind] = useState("complaint");
  const mediaRef = useRef<MediaRecorder | null>(null);
  const speechRef = useRef<{ stop: () => void } | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const levelTimerRef = useRef<number | null>(null);
  const peakLevelRef = useRef<number>(0);
  const chunks = useRef<Blob[]>([]);
  const addFactFormRef = useRef<HTMLFormElement | null>(null);

  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  const [adviceEn, setAdviceEn] = useState(plan?.advice_en ?? "");
  const [adviceKn, setAdviceKn] = useState(plan?.advice_kn ?? "");
  const [warningKn, setWarningKn] = useState(plan?.warning_signs_kn ?? "");
  const [recheck, setRecheck] = useState(plan?.recheck_days ?? 3);
  const [medicines, setMedicines] = useState<Medicine[]>(plan?.medicines ?? []);
  const [medName, setMedName] = useState("");
  const [medDose, setMedDose] = useState("");
  const [medDays, setMedDays] = useState(3);
  const [medTimes, setMedTimes] = useState<string[]>(["morning", "night", "after food"]);
  const [timingOpen, setTimingOpen] = useState(false);

  const TIMING_OPTIONS = [
    { value: "morning", label: "Morning (8:00 AM)" },
    { value: "afternoon", label: "Afternoon (1:00 PM)" },
    { value: "night", label: "Night (8:00 PM)" },
    { value: "before food", label: "Before food" },
    { value: "after food", label: "After food" },
  ];

  function toggleMedTime(val: string) {
    setMedTimes((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  }

  function addMedicineRow() {
    const name = medName.trim();
    const dose = medDose.trim() || "1 tablet";
    if (!name) return;
    const times = medTimes.length > 0 ? medTimes : ["morning"];
    setMedicines((prev) => [
      ...prev,
      { name, dose, times, days: Math.max(1, medDays || 1), pictogram: "tablet" },
    ]);
    setMedName("");
    setMedDose("");
    setTimingOpen(false);
  }

  const flags = facts.filter((f) => f.is_red_flag);
  const understood = facts.filter((f) => !f.is_red_flag);
  const needsConfirm = !canSendCarePlan(plan);

  useEffect(() => {
    return () => {
      const recorder = mediaRef.current;
      if (recorder) {
        recorder.onstop = null;
        recorder.ondataavailable = null;
        recorder.stream.getTracks().forEach((t) => t.stop());
        if (recorder.state !== "inactive") recorder.stop();
        mediaRef.current = null;
      }
      speechRef.current?.stop();
      speechRef.current = null;
      if (levelTimerRef.current !== null) {
        window.clearInterval(levelTimerRef.current);
        levelTimerRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!transcribing) return;
    const startedAt = Date.now();
    setTranscribeSeconds(0);
    const timer = window.setInterval(() => {
      setTranscribeSeconds(Math.round((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [transcribing]);

  function stopAudioMeter() {
    if (levelTimerRef.current !== null) {
      window.clearInterval(levelTimerRef.current);
      levelTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicLevel(0);
  }

  async function startRecording() {
    setAudioWarning(null);
    setSaveNotice(null);
    peakLevelRef.current = 0;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      try {
        const ctx = new AudioContext();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const buf = new Uint8Array(analyser.fftSize);
        audioCtxRef.current = ctx;
        levelTimerRef.current = window.setInterval(() => {
          analyser.getByteTimeDomainData(buf);
          let sumSq = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i] - 128) / 128;
            sumSq += v * v;
          }
          const rms = Math.sqrt(sumSq / buf.length);
          const pct = Math.min(100, Math.round(rms * 320));
          if (pct > peakLevelRef.current) peakLevelRef.current = pct;
          setMicLevel(pct);
        }, 100);
      } catch {
        // Optional WebAudio meter
      }

      const recorder = new MediaRecorder(stream);
      chunks.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data);
      };
      recorder.onstop = async () => {
        stopAudioMeter();
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size < 800) {
          setAudioWarning("Recording was too short or empty. Hold record while speaking clearly into the microphone.");
          return;
        }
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

        setTranscribing(true);
        try {
          const trRes = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "content-type": blob.type },
            body: blob,
          });
          if (trRes.ok) {
            const trData = (await trRes.json()) as {
              configured?: boolean;
              text?: string;
              en?: string;
              silent?: boolean;
            };
            if (trData.silent) {
              setAudioWarning(
                "No speech signal was detected in the recording (microphone appeared muted or silent). Check your browser/OS mic input or test with a Demo script line.",
              );
            } else if (trData.configured) {
              const knOut = (trData.text || "").trim();
              const enOut = (trData.en || "").trim();
              if (knOut) {
                setKn(knOut);
                setEn(enOut || fallbackKannadaToEnglish(knOut));
              } else {
                setAudioWarning(
                  "Could not recognize clear Kannada speech from that clip. Speak closer to the mic or edit the text below.",
                );
              }
            }
          } else {
            setAudioWarning("Local ASR service is still warming up or returned an error. Try again in a few seconds.");
          }
        } catch {
          setAudioWarning("Could not reach /api/transcribe. Check that the ASR container is running.");
        } finally {
          setTranscribing(false);
        }
      };
      recorder.start();
      mediaRef.current = recorder;

      const SpeechRec = (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown }).SpeechRecognition
        || (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const rec = new SpeechRec() as {
            lang: string;
            continuous: boolean;
            interimResults: boolean;
            onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
            onerror: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
          rec.lang = "kn-IN";
          rec.continuous = true;
          rec.interimResults = false;
          rec.onresult = (e) => {
            let added = "";
            for (let i = e.resultIndex; i < e.results.length; i++) {
              if (e.results[i].isFinal) {
                added += (added ? " " : "") + e.results[i][0].transcript.trim();
              }
            }
            if (added) {
              setKn((prev) => {
                const nextKn = prev.trim() ? `${prev.trim()} ${added}` : added;
                setEn((prevEn) => prevEn.trim() || fallbackKannadaToEnglish(nextKn));
                return nextKn;
              });
            }
          };
          rec.onerror = () => {};
          rec.start();
          speechRef.current = rec;
        } catch {
          // SpeechRecognition optional; server-side ASR handles Firefox and all browsers
        }
      }

      setRecording(true);
    } catch {
      alert("The microphone is blocked. Allow it in the browser, or type the transcript below.");
    }
  }

  function stopRecording() {
    speechRef.current?.stop();
    speechRef.current = null;
    stopAudioMeter();
    mediaRef.current?.stop();
    setRecording(false);
  }

  function saveSegment() {
    if (!kn.trim()) return;
    setAudioWarning(null);
    start(async () => {
      const res = await addSegment(visit.id, { kn, en, kind, audioPath });
      setSaveNotice(res);
      setKn("");
      setEn("");
      setAudioPath(null);
      setKind("answer");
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
          <div className="row-between" style={{ alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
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
              Red-flag rules run on transcript text. If the transcript is poor or was never captured, flags may miss symptoms.
            </p>
          </div>
          <div className="row" style={{ gap: 6, flexShrink: 0 }}>
            {/* Show blocking message if any red flag is unacknowledged */}
            {flags.some((f) => !f.acknowledged_at) && (
              <span className="chip chip-red" style={{ marginRight: 4 }}>
                Acknowledge red flags first
              </span>
            )}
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
            The Kannada voice note and the pictogram card are queued for the patient&apos;s Telegram. This is also shown in the preview.
          </div>
        </div>
      ) : null}

      <nav className="stepper" aria-label="Visit steps">
        <button
          type="button"
          className={`step-btn ${step === "record" ? "active" : ""}`}
          onClick={() => setStep("record")}
        >
          1. Record ({utterances.length})
        </button>
        <button
          type="button"
          className={`step-btn ${step === "review" ? "active" : ""}`}
          onClick={() => setStep("review")}
        >
          2. Review &amp; Follow-up ({understood.length})
        </button>
        <button
          type="button"
          className={`step-btn ${step === "plan" ? "active" : ""}`}
          onClick={() => setStep("plan")}
        >
          3. Plan &amp; Send
        </button>
      </nav>

      <div className={step === "plan" ? "grid-2" : "workspace-single"}>
        {/* ---------------- workspace ---------------- */}
        <div className="stack" style={{ gap: 20 }}>
          {/* segments */}
          {step === "record" ? (
          <>
          <section className="card">
            <div className="card-head">
              <h2>What the patient said</h2>
              <span style={{ flex: 1 }} />
              <span className="chip">{utterances.length} recorded</span>
            </div>
            <div className="card-body">
              {utterances.length === 0 ? (
                <div className="empty" style={{ marginBottom: 16 }}>
                  Nothing recorded yet. Press record and hand the device to the patient.
                </div>
              ) : (
                <div style={{ marginBottom: 16 }}>
                  {utterances.map((u) => (
                    <div key={u.id} className="segment">
                      <div className="row-between" style={{ marginBottom: 8 }}>
                        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                          <span className="chip">{u.seq}</span>
                          <span className="tiny muted">{u.kind}</span>
                          {u.confidence !== null && u.confidence < 0.85 ? (
                            <span className="chip chip-saffron">low confidence, check this</span>
                          ) : null}
                        </div>
                        <div className="row" style={{ gap: 6, alignItems: "center", minWidth: 0 }}>
                          {u.audio_path ? (
                            <audio controls preload="none" src={audioUrl(u.audio_path)} />
                          ) : (
                            <span className="tiny muted" style={{ whiteSpace: "nowrap" }}>no audio in demo</span>
                          )}
                          {canEditCarePlan(visit.status) ? (
                            <button
                              type="button"
                              className="iconbtn"
                              title="Delete segment"
                              aria-label="Delete segment"
                              disabled={pending}
                              onClick={() => start(async () => { await deleteSegment(u.id, visit.id); router.refresh(); })}
                            >
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
                              </svg>
                            </button>
                          ) : null}
                        </div>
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

                <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <button
                    type="button"
                    className={`btn ${recording ? "btn-danger" : ""}`}
                    disabled={uploading || transcribing}
                    onClick={recording ? stopRecording : startRecording}
                  >
                    {recording ? "Stop recording" : "Record patient answer"}
                  </button>
                  {recording ? (
                    <div className="row" style={{ gap: 6, alignItems: "center" }} title="Microphone input level">
                      <span className="tiny muted">Mic</span>
                      <div style={{ width: 72, height: 8, background: "var(--line)", borderRadius: 4, overflow: "hidden" }}>
                        <div
                          style={{
                            width: `${micLevel}%`,
                            height: "100%",
                            background: micLevel > 5 ? "var(--teal)" : "var(--saffron)",
                            transition: "width 80ms linear",
                          }}
                        />
                      </div>
                    </div>
                  ) : null}
                  {uploading ? (
                    <span className="chip">
                      <span className="spinner" aria-hidden="true" />
                      saving audio…
                    </span>
                  ) : null}
                  {transcribing ? (
                    <span className="chip chip-teal">
                      <span className="spinner" aria-hidden="true" />
                      transcribing Kannada &rarr; English…
                      <span aria-hidden="true" style={{ fontVariantNumeric: "tabular-nums" }}>
                        {transcribeSeconds}s
                      </span>
                    </span>
                  ) : null}
                  {audioPath && !transcribing ? <span className="chip chip-green">audio saved</span> : null}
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

                {transcribing ? (
                  <p className="hint" role="status">
                    Transcription runs on this machine&apos;s CPU. The first run can take a minute or more while the
                    Kannada speech and translation models load; later runs are faster. Keep this tab open.
                  </p>
                ) : null}

                {audioWarning ? (
                  <div className="banner small" style={{ borderLeft: "3px solid var(--saffron)" }}>
                    {audioWarning}
                  </div>
                ) : null}

                {saveNotice ? (
                  <div className="banner banner-teal small" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    <div>
                      <strong>Segment #{saveNotice.seq} saved.</strong>{" "}
                      Extracted {saveNotice.extractedCount} clinical fact{saveNotice.extractedCount === 1 ? "" : "s"}
                      {saveNotice.redFlagCount > 0 ? ` and ${saveNotice.redFlagCount} red flag` : ""}
                      {saveNotice.en ? ` — "${saveNotice.en}"` : "."}
                    </div>
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => setStep("review")}>
                      Review extracted facts &rarr;
                    </button>
                  </div>
                ) : null}

                <div className="field">
                  <label htmlFor="kn">Kannada, patient&apos;s exact words</label>
                  <textarea id="kn" value={kn} onChange={(e) => setKn(e.target.value)} className="kn" placeholder="ನನಗೆ ಹೊಟ್ಟೆ ನೋವು ಇದೆ" />
                </div>
                <div className="field">
                  <label htmlFor="en">Working English (auto-translated, editable)</label>
                  <textarea id="en" value={en} onChange={(e) => setEn(e.target.value)} placeholder="I have stomach pain" />
                </div>

                <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <span className="tiny muted">Sample lines</span>
                  {DEMO_LINES.map((line, i) => (
                    <button
                      key={i}
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: "4px 10px", fontSize: 12 }}
                      onClick={() => { setAudioWarning(null); setKn(line.kn); setEn(line.en); }}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={saveSegment}
                  disabled={pending || uploading || transcribing || !kn.trim()}
                >
                  {pending ? "Saving & extracting..." : "Save segment and extract"}
                </button>
                <p className="hint">
                  Recordings are stored locally and automatically transcribed from Kannada into Working English via the local ASR service. Replay works when a segment has saved audio.
                </p>
              </div>
            </div>
          </section>
          <div className="step-nav">
            <span />
            <button type="button" className="btn" onClick={() => setStep("review")}>
              Next: Review &amp; Follow-up
            </button>
          </div>
          </>
          ) : null}

          {/* facts */}
          {step === "review" ? (
          <>
          <section className="card">
            <div className="card-head">
              <div>
                <h2>What was recorded</h2>
                <div className="tiny muted">Facts with linked audio replay that segment. Others carry a source chip.</div>
              </div>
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
                            {f.source === "patient"
                              ? utterances.some((u) => u.id === f.utterance_id && u.audio_path)
                                ? "heard from patient"
                                : "heard from patient (no audio in demo)"
                              : f.source}
                          </span>
                          {f.doctor_edited ? <span className="chip chip-green">edited</span> : null}
                          {f.amended_of ? (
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
                ref={addFactFormRef}
                className="row"
                style={{ gap: 8, flexWrap: "wrap" }}
                action={(formData) => {
                  const label = String(formData.get("label") || "");
                  const value = String(formData.get("value") || "");
                  start(async () => {
                    await addFact(visit.id, label, value);
                    addFactFormRef.current?.reset();
                    router.refresh();
                  });
                }}
              >
                <input name="label" placeholder="label, e.g. allergy" style={{ flex: "1 1 130px", minWidth: 0 }} />
                <input name="value" placeholder="what the patient said" style={{ flex: "2 1 160px", minWidth: 0 }} />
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
                  <div key={q.id} className="row-between" style={{ gap: 8, flexWrap: "wrap" }}>
                    <div>
                      <div className="kn small">{q.question_kn}</div>
                      <div className="tiny muted">{q.question_en}</div>
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                      {q.answer_yes_no === null ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={pending}
                            onClick={() => start(async () => { await answerQuestion(q.id, visit.id, true); router.refresh(); })}
                          >
                            Yes
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={pending}
                            onClick={() => start(async () => { await answerQuestion(q.id, visit.id, false); router.refresh(); })}
                          >
                            No
                          </button>
                        </>
                      ) : (
                        <span className={`chip ${q.answer_yes_no ? "chip-green" : "chip-red"}`}>
                          {q.answer_yes_no ? "yes" : "no"}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}

              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                <input
                  value={customQuestionEn}
                  onChange={(e) => setCustomQuestionEn(e.target.value)}
                  placeholder="Ask in English (auto-translated to Kannada)"
                  style={{ flex: "1 1 180px", minWidth: 0 }}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={pending || !customQuestionEn.trim()}
                  onClick={() =>
                    start(async () => {
                      await askQuestion(visit.id, "", customQuestionEn);
                      setCustomQuestionEn("");
                      router.refresh();
                    })
                  }
                >
                  Ask in Kannada
                </button>
                <button
                  type="button"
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
                  Suggested question
                </button>
              </div>
            </div>
          </section>
          <div className="step-nav">
            <button type="button" className="btn" onClick={() => setStep("record")}>
              Back to Record
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setStep("plan")}>
              Next: Plan &amp; Send
            </button>
          </div>
          </>
          ) : null}

          {/* plan */}
          {step === "plan" ? (
          <>
          <section className="card">
            <div className="card-head">
              <h2>The plan</h2>
              <span style={{ flex: 1 }} />
              {plan?.confirmed_by_patient ? <span className="chip chip-green">doctor attested</span> : null}
            </div>
            <div className="card-body stack">
              <div className="field">
                <label htmlFor="adviceEn">Advice, English</label>
                <textarea id="adviceEn" value={adviceEn} onChange={(e) => setAdviceEn(e.target.value)}
                  placeholder="Light food, ORS, come back in three days if the pain continues." />
              </div>
              <div className="field">
                <label htmlFor="adviceKn">Advice, Kannada, spoken to the patient</label>
                <textarea id="adviceKn" value={adviceKn} onChange={(e) => setAdviceKn(e.target.value)} className="kn"
                  placeholder="ಹಗುರವಾದ ಆಹಾರ ತಿನ್ನಿ. ಓಆರ್‌ಎಸ್ ಕುಡಿಯಿರಿ." />
              </div>
              <div className="field">
                <label htmlFor="warning">Warning signs, Kannada</label>
                <input id="warning" value={warningKn} onChange={(e) => setWarningKn(e.target.value)} className="kn"
                  placeholder="ತೀವ್ರ ನೋವು, ರಕ್ತ ವಾಂತಿ, ಪ್ರಜ್ಞೆ ತಪ್ಪಿದರೆ ತಕ್ಷಣ ಬನ್ನಿ." />
              </div>

              {/* Prescribed medicines builder (feeds deterministic Patient App reminders) */}
              <div className="med-builder">
                <div className="row-between" style={{ marginBottom: 8 }}>
                  <span className="small strong">Prescribed medicines</span>
                  <span className="tiny muted">Directly generates offline patient reminders</span>
                </div>

                {medicines.length > 0 ? (
                  <div className="stack" style={{ gap: 6, marginBottom: 12 }}>
                    {medicines.map((m, idx) => (
                      <div key={idx} className="med-builder-row">
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="small strong">{m.name}</div>
                          <div className="tiny muted">
                            {m.dose} · {m.times.join(", ")} · {m.days} days
                          </div>
                        </div>
                        {canEditCarePlan(visit.status) ? (
                          <button
                            type="button"
                            className="iconbtn"
                            aria-label={`Remove ${m.name}`}
                            onClick={() => setMedicines((prev) => prev.filter((_, i) => i !== idx))}
                          >
                            ✕
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                {canEditCarePlan(visit.status) ? (
                  <div className="stack" style={{ gap: 8 }}>
                    <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                      <input
                        type="text"
                        value={medName}
                        onChange={(e) => setMedName(e.target.value)}
                        placeholder="Medicine name (e.g. Paracetamol 500mg)"
                        style={{ flex: "2 1 180px" }}
                      />
                      <input
                        type="text"
                        value={medDose}
                        onChange={(e) => setMedDose(e.target.value)}
                        placeholder="Dose (e.g. 1 tablet)"
                        style={{ flex: "1 1 110px" }}
                      />
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={medDays}
                        onChange={(e) => setMedDays(Number(e.target.value))}
                        aria-label="Days"
                        title="Days"
                        style={{ width: 72 }}
                      />
                    </div>

                    {/* Slide-down multi-select timing & food dropdown */}
                    <div className="timing-dropdown">
                      <button
                        type="button"
                        className="timing-trigger"
                        onClick={() => setTimingOpen((o) => !o)}
                        aria-expanded={timingOpen}
                      >
                        <span className="small">
                          {medTimes.length > 0 ? medTimes.join(" · ") : "Select timing & food schedule"}
                        </span>
                        <span className="tiny muted">{timingOpen ? "▴" : "▾"}</span>
                      </button>
                      <div className={`timing-panel${timingOpen ? " is-open" : ""}`}>
                        <div className="timing-panel-inner">
                          {TIMING_OPTIONS.map((opt) => {
                            const active = medTimes.includes(opt.value);
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                className={`timing-opt${active ? " is-selected" : ""}`}
                                onClick={() => toggleMedTime(opt.value)}
                              >
                                <span>{active ? "✓" : "+"}</span>
                                <span>{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!medName.trim()}
                      onClick={addMedicineRow}
                      style={{ alignSelf: "flex-start" }}
                    >
                      + Add medicine to prescription
                    </button>
                  </div>
                ) : null}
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
                  disabled={pending || !canEditCarePlan(visit.status)}
                  onClick={() =>
                    start(async () => {
                      await savePlan(visit.id, {
                        adviceEn,
                        adviceKn,
                        warningKn,
                        recheckDays: recheck,
                        medicines,
                      });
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
                  {plan?.confirmed_by_patient ? "Confirmation recorded" : "Doctor records confirmation"}
                </button>
                <span style={{ flex: 1 }} />
                <button
                  className="btn btn-primary"
                  disabled={pending || needsConfirm || visit.status === "sent"}
                  onClick={() => start(async () => { await approveAndSend(visit.id); router.refresh(); })}
                >
                  {visit.status === "sent" ? "Already sent" : "Approve and send"}
                </button>
              </div>
              <p className="hint">
                The send button stays locked until the plan exists and confirmation is recorded. In demo, confirmation is doctor attestation; patient voice capture is not implemented.
              </p>
            </div>
          </section>
          <div className="step-nav">
            <button type="button" className="btn" onClick={() => setStep("review")}>
              Back to Review
            </button>
            <span />
          </div>
          </>
          ) : null}
        </div>

        {/* ---------------- preview ---------------- */}
        {step === "plan" ? (
        <div className="stack preview-sticky" style={{ gap: 12 }}>
          <div className="row-between">
            <div className="eyebrow">SwasthVaani Patient App (Offline)</div>
            <div className="row" style={{ gap: 8 }}>
              <span className={`chip ${delivery ? "chip-green" : ""}`}>
                {delivery ? delivery.status : "not sent"}
              </span>
              <Link
                href={`/patient?visit=${encodeURIComponent(visit.code)}`}
                target="_blank"
                className="btn btn-ghost btn-sm"
              >
                Open full screen ↗
              </Link>
            </div>
          </div>

          <PatientAppSim
            visitId={visit.id}
            visitCode={visit.code}
            clinicCode={visit.clinic_code}
            patientName={visit.patient_name}
            patientCode={visit.patient_code}
            adviceKn={adviceKn}
            adviceEn={adviceEn}
            warningKn={warningKn}
            medicines={medicines}
            recheckDays={recheck}
            confirmedInitial={Boolean(plan?.confirmed_by_patient)}
            factsSummary={understood.map((f) => (f.value ? `${f.label}: ${f.value}` : f.label))}
          />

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
        ) : null}
      </div>
      <PageFoot />
    </main>
  );
}

function ReplayButton({ utteranceId, utterances }: { utteranceId: string; utterances: Utterance[] }) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const source = utterances.find((u) => u.id === utteranceId);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  if (!source?.audio_path) {
    return (
      <span
        className="iconbtn"
        title="No saved audio for this segment"
        aria-label="No saved audio for this segment"
        style={{ opacity: 0.45, cursor: "default" }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
        </svg>
      </span>
    );
  }

  return (
    <button
      type="button"
      className="iconbtn"
      title={playing ? "Pause linked audio segment" : "Press Replay to hear the linked audio segment"}
      aria-label={playing ? "Pause linked audio segment" : "Press Replay to hear the linked audio segment"}
      onClick={() => {
        if (playing && audioRef.current) {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
          audioRef.current = null;
          setPlaying(false);
          return;
        }
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current = null;
        }
        const audio = new Audio(audioUrl(source.audio_path!));
        audioRef.current = audio;
        setPlaying(true);
        audio.onended = () => {
          setPlaying(false);
          audioRef.current = null;
        };
        audio.onerror = () => {
          setPlaying(false);
          audioRef.current = null;
        };
        void audio.play().catch(() => {
          setPlaying(false);
          audioRef.current = null;
        });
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
