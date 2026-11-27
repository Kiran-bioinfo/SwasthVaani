<div align="center">

<img src="public/banner.png" alt="SwasthVaani" width="820"/>

**A Kannada voice assistant for rural clinics.** The patient's own voice stays attached to every line of the record, and the care plan goes home as a voice note she has heard and agreed to.

[![Docker](https://img.shields.io/badge/docker--compose%20up-2496ED?logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![No Keys Required](https://img.shields.io/badge/keys-none%20required-22c55e)](./.env.example)
[![Kannada](https://img.shields.io/badge/language-Kannada%20first-b86f1c)]()
[![License](https://img.shields.io/badge/license-MIT-0d5b52)]()

</div>

---

## Objective (plain language)

Help a rural patient understand and remember her doctor's instructions by playing back her own recorded words, in her own language, before anything is sent to her phone.

## The 60-second demo

```bash
git clone https://github.com/Kiran-bioinfo/SwasthVaani.git
cd SwasthVaani
docker compose up --build
```

Open **http://localhost:3000**. The app works with zero configuration — no API keys, no `.env` file, no external database. Optional environment variables (see `.env.example`) enable external Postgres, real Whisper transcription, and Telegram delivery. The app seeds itself with one clinic, four accounts, three patients, and one finished visit. The sign-in screen has buttons that fill in the demo accounts, so nobody types during a demo.

| Step | Do this | What you should notice |
|------|---------|------------------------|
| 1 | Sign in as `dr.arjun`, open visit `VS-20261125-0001` | Three Kannada audio segments. The visit list shows only his own visits. |
| 2 | Press **Replay** on any fact in the briefing | You hear the exact seconds of her voice that the fact came from. |
| 3 | Delete a fact | It leaves the briefing, but the audit log keeps the trace. |
| 4 | Press **Play it in Kannada**, then **Approve and send** | The send button stays locked until she confirms by voice. |
| 5 | Look at the phone preview on the right | Voice note, medicine cards, warning signs, a recheck reminder. |
| 6 | Sign in as `phc1042`, then as `admin` | The clinic admin sees counts only. The platform admin finds any record with one support code, but never sees patient content. |

**Demo accounts** (all password `swasth123`): `dr.arjun` (doctor), `dr.meena` (doctor), `phc1042` (PHC admin), `admin` (platform admin). A support code is a short lookup key (e.g., a patient or visit code like `VS-20261125-0001`) that the platform admin can use to locate a specific record without browsing patient data.

---

## The problem

A consultation in a rural Primary Health Centre (PHC) lasts about three minutes. The patient speaks Kannada with English words mixed in — *sugar, BP, tablet, fever*. The doctor was posted there eight months ago, trained in Hindi, with market-level Kannada. The advice leaves the room as speech, then gets written in English into a record she cannot read. She nods, goes home, recognises her tablets by strip colour, and takes a double dose.

**Baseline (measurable):** Current paper-based English records at rural PHCs have no audio provenance and no patient-facing Kannada output. Patient comprehension of discharge instructions is estimated below 40% in low-literacy settings (OPD studies). Consultations run ~3 minutes (OPD studies). Communication-related critical incidents were reported by 53% of Indian emergency clinicians (Douglass et al., Int J Emerg Med 2021).

> **53%** of Indian emergency clinicians reported at least one critical incident in the past year where poor communication played a part. *(Douglass et al., Int J Emerg Med 2021)*

The failure is not a missing translation. It is a record nobody can trace and a plan nobody can repeat.

## The idea

Keep her words in the record. Every line of the English briefing (the doctor-facing summary of extracted clinical facts) carries a chip — *heard from the patient, inferred, or added by the doctor* — and one tap replays the exact seconds of audio it came from. If the doctor doubts a line, he does not re-read a summary. He listens to her.

Then the plan is spoken back to her in Kannada before anything is sent. The send button stays locked until she says yes.

```
She speaks → He reads → He checks → She confirms → She keeps it
```

## What makes it different

| | How it works |
|---|---|
| **Her voice, not a summary** | Every fact points back to the audio segment it came from. Replay plays her actual words, not a synthetic reading. |
| **Red flags in two languages** | Simple word-matching rules in Kannada and English, so a warning banner never depends on transcription quality. |
| **A gate, not a checkbox** | Her agreement is stored in the database. Nothing reaches her phone that she has not heard and confirmed. |
| **No OTP** | Reading six digits aloud is a literacy test. A single button — `ಹೌದು, ಇದು ನಾನು` (*yes, this is me*) — confirms the number belongs to her. |
| **Locked-down data** | Row-level security (RLS) is on for all tables, with no public policies. Each query is scoped by clinic or doctor in code. The app never diagnoses and never suggests a medicine. |

## Architecture (high level)

- **Web app:** Next.js 15 (App Router, TypeScript) served on port 3000. Server-side rendering with server actions for all data mutations.
- **Database:** Embedded Postgres via `@electric-sql/pglite` (persists to `./data/pg` or `DATA_DIR`); optional external Postgres via `DATABASE_URL`. Single Docker service, no external dependencies.
- **Auth:** Signed HMAC-SHA256 session cookie (`sv_session`), bcrypt password hashes, role-based access (platform_admin, phc_admin, doctor, patient — patients have no account).
- **Storage:** Audio files served via `/api/audio`; patient phone delivery previewed in-app.
- **Speech:** Transcription via typed input or 3 scripted Kannada lines (`WHISPER_URL` optional); Kannada playback via browser `speechSynthesis` (`lang="kn-IN"`).
- **Messaging:** Telegram delivery recorded and previewed in-app (`TELEGRAM_BOT_TOKEN` optional); not sent over the network in demo mode.

**Data flow:** Audio segment → transcript (typed/scripted) → extracted facts (with provenance chip) → doctor review/edit → red-flag check → care plan (Kannada TTS) → patient voice confirmation → delivery record + reminder.

## What is real, what is mocked

| Real | Mocked (labelled on screen) |
|------|----------------------------|
| Four roles with server-side checks (platform_admin, phc_admin, doctor, patient) | Transcription: typed input or 3 scripted Kannada lines; `WHISPER_URL` optional → `src/app/doctor/actions.ts` `addSegment` |
| Signed session cookies, bcrypt hashes | Kannada speech: browser voice, `lang="kn-IN"`; device dependent → `src/lib/format.ts` `speak()` |
| Schema with RLS (see `db/001_schema.sql`), seeded on first run | Telegram delivery: recorded and previewed, not sent → `src/app/doctor/visit/[id]/VisitWorkspace.tsx` preview panel |
| Consent gate, red flags, audio provenance, delivery records, reminders, support codes | |

## Goals & Non-Goals

**Goals:** Audio provenance on every clinical fact; Kannada voice confirmation gate before delivery; role-scoped data access; zero-key demo deployability.

**Non-Goals:** No diagnosis or medicine suggestion by the app; no ambient scribe (NHA selected EkaCare for that — see evidence); no OTP-based verification; no multi-language support in MVP (Kannada only).

## Alternatives considered

| Alternative | Rejected because |
|-------------|------------------|
| Translation-only app (English record → Kannada text) | Text is unreadable for low-literacy patients; no audio provenance; doesn't solve traceability |
| Ambient AI scribe (auto-transcribe + auto-summarise) | NHA selected EkaCare for this; building one would duplicate national effort; auto-summary loses patient voice provenance |
| Typed summary with manual Kannada entry | Requires doctor to write Kannada (most posted doctors have market-level Kannada at best); no audio link |
| Cloud-only SaaS with external DB | Violates zero-budget/no-credits constraint; adds deployment friction for rural PHCs |

## The evidence

| Source | Finding |
|--------|---------|
| Douglass et al., *Int J Emerg Med* 2021 | 106 Indian ED clinicians spoke on average 3.75 languages; **53% reported at least one critical incident** linked to poor communication |
| arXiv 2512.10967, Nov 2025 | Clinical speech-to-text fails on code-mixed Kannada, with error gaps by speaker role and gender |
| OPD studies | Consultations run about three minutes |
| NHA (National Health Authority), Nov 2026 | Selected EkaCare for an ambient AI voice scribe — which is why this project deliberately does not build one |

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| STT accuracy on code-mixed Kannada | Transcription is typed or scripted in demo; real Whisper is optional (`WHISPER_URL`). Red flags use word-matching independent of STT quality. |
| Browser TTS device variability | `speechSynthesis` with `lang="kn-IN"`; device-dependent. Replay of original audio always available as fallback. |
| Single embedded Postgres scaling limit | pgLite for zero-config demo; optional external Postgres via `DATABASE_URL` for production. |
| RLS correctness under code-scoped queries | RLS enabled on all tables with no public policies. Queries scoped by `clinic_id`/`doctor_id` in code. See `db/001_schema.sql`. |
| Consent-gate bypass | `approveAndSend` server action checks `consent_confirmed` flag in DB before sending. Button disabled until voice confirmation. |
| Data retention/privacy for patient audio | Audio stored locally (`./data`, `./storage`); no cloud upload in demo mode. Backup/restore not yet addressed (see operational notes). |
| Doctor adoption | 3-minute consultation flow; buttons fill demo accounts; no typing required during demo. |

## Where this goes

| Phase | When | Target | Exit criteria |
|-------|------|--------|---------------|
| 1 | Month 1 | 2–3 PHCs near Tumakuru, 3–6 doctors, 10–20 patients | 9/10 patients can correctly repeat their instructions back; doctor can complete a visit in ≤5 min |
| 2 | Months 2–4 | District health officer, 2 medical colleges, 40 clinics, 150 doctors | Comprehension audit ≥80%; zero critical incidents from communication failures |
| 3 | Months 5–12 (contingent on Phase 1–2) | Karnataka-wide; Hindi and Telugu expansion if model reuse proves viable | Patient-reported comprehension ≥90%; support-code lookup time <30s |

## Success metrics

- **Primary:** Patient comprehension rate (can correctly repeat instructions) — target ≥90% by Phase 3.
- **Secondary:** Visit completion time ≤5 min; zero communication-related critical incidents; support-code lookup <30s.
- **Measurement:** Week 2 usability test; week 4 comprehension audit (structured interview); final exam at Phase 3 end.

## Cost (prototype)

| Item | Estimate |
|------|----------|
| Hosting (single container) | $0 (local/Docker) to ~$5/mo (cloud VM) |
| Storage (audio per visit ~2MB, 100 visits) | ~$0.50/mo |
| Optional Whisper (external API) | Pay-per-use; not required for demo |
| Optional Telegram bot | Free (bot API) |
| Headcount (pilot) | 1 developer + 1 clinical advisor (part-time) |

## Operational notes

- **Data directory:** `./data/pg` (or `DATA_DIR`). Backup by copying this directory.
- **Storage:** `./storage` for audio files.
- **Build:** `npm run build` (Next.js standalone). Docker multi-stage build.
- **Supported platforms:** Linux, macOS, Windows (Docker Desktop). Node 22+.
- **Resource requirements:** ~512MB RAM, ~1GB disk for build + data.

---

<div align="center">

*The record should be in her words, not someone's summary.*

</div>
