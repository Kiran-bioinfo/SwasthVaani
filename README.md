<div align="center">

# 🩺 SwasthVaani

### *The record should be in her words, not someone's summary.*

**A Kannada voice assistant for rural PHCs — where every line of the English briefing replays the patient's own audio, and the plan goes home as a voice note.**

[![Docker](https://img.shields.io/badge/docker-compose%20up-2496ED?logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![No Keys Required](https://img.shields.io/badge/keys-none%20required-22c55e)](./.env.example)
[![Kannada](https://img.shields.io/badge/language-Kannada%20first-b86f1c)]()
[![License](https://img.shields.io/badge/license-MIT-0d5b52)]()

</div>

---

## 🎯 The problem in one breath

A consultation in a rural PHC lasts **about three minutes**. The patient speaks Kannada with English words mixed in — *sugar, BP, tablet, fever*. The doctor may have been posted there eight months ago, trained in Hindi, holding market-level Kannada. The advice leaves the room as speech. It gets written in English, in a register the patient never used, into a record she cannot read. She nods, goes home, identifies her tablets by strip colour, and takes a double dose.

> **53%** of Indian emergency clinicians reported at least one critical incident in the past year where poor communication played a part. *(Douglass et al., Int J Emerg Med 2021)*

The failure is not a missing translation. It is a **record nobody can trace** and a **plan nobody can repeat**.

---

## 💡 The idea

**Provenance beats fluency.** Instead of summarising the visit into fluent English and hoping it is right, SwasthVaani keeps the patient's own words attached to every line of the record. Each fact carries a chip — *heard, inferred, or added by the doctor* — and one tap replays the exact seconds of audio it came from.

Then the plan is spoken back to her in Kannada before anything is sent. The send button stays locked until she agrees.

```
She speaks → He reads → He checks → She confirms → She keeps it
```

---

## ⚡ Run it in 10 seconds

```bash
docker compose up --build
```

Open **http://localhost:3000**. No keys. No `.env`. No external database. The app seeds itself with one clinic, four accounts, three patients, and one finished visit.

```bash
docker compose down -v   # wipe and start fresh
```

<|end|> Role | Username | Password | Sees |
|------|----------|----------|------|
| 👨‍⚕️ Doctor | `dr.arjun` | `swasth123` | Only his own visits |
| 👩‍⚕️ Doctor | `dr.meena` | `swasth123` | Only her own visits |
| 🏥 PHC Admin | `phc1042` | `swasth123` | Doctors and counts, **never clinical text** |
| 🌐 Platform Admin | `admin` | `swasth123` | Every clinic, support lookup, audit log |

The sign-in screen has buttons that fill these in. Nobody types during a demo.

---

## 🎬 The three-minute walkthrough

| Step | What you see | Why it matters |
|------|-------------|----------------|
| 1 | Sign in as `dr.arjun` → visit list | One open visit, one sent visit. He owns only his data. |
| 2 | Open `VS-20261125-0001` | Three Kannada segments, each with its own audio player. |
| 3 | Press **Replay** on any fact | You hear the *exact seconds* the fact came from. |
| 4 | Delete a fact | It leaves the briefing. The audit log keeps the trace. |
| 5 | **Play it in Kannada** → **She confirmed by voice** → **Approve and send** | The send button stays locked until she agrees. |
| 6 | Right column: phone preview | Voice note, medicine cards, warning signs, handshake button, recheck reminder. |
| 7 | Sign in as `phc1042` | Counts only. No clinical text anywhere. |
| 8 | Sign in as `admin` → paste `PT-7F3K9Q` | One support code finds the right record instantly. |

---

## 🧠 What makes it different

| Feature | How it works |
|---------|-------------|
| **Provenance** | Every fact points at the segment it came from. Replay plays her voice, not a synthetic reading. |
| **Red flags** | Deterministic keyword rules in Kannada *and* English. A red banner does not depend on transcription quality. |
| **Confirmation gate** | The patient's agreement is a database gate, not a checkbox in a flow. Nothing reaches her phone that she has not heard and agreed to. |
| **No OTP** | Reading six digits aloud is a literacy test. The handshake button `ಹೌದು, ಇದು ನಾನು` (yes, this is me) confirms the number belongs to her. |
| **Manual fallback** | Every screen has a path that works without network, because a PHC corridor does not promise connectivity. |
| **Role isolation** | Row-level security on every table with no policies. The server scopes every query by clinic or doctor in code. |

---

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────────────────┐
│  Browser (Next.js 15 App Router + TypeScript + CSS)          │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐     │
│  │  Doctor   │  │  PHC     │  │ Platform │  │  Patient │     │
│  │  /doctor  │  │  /phc    │  │/platform │  │  (chat)  │     │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘     │
│       └──────────────┴─────────────┴─────────────┘            │
│                      │                                       │
│              Server Actions + API Routes                      │
│              (auth, visits, audio, health)                    │
│                      │                                       │
│  ┌───────────────────┴───────────────────┐                   │
│  │  @electric-sql/pglite (embedded)      │                   │
│  │  or pg (when DATABASE_URL is set)     │                   │
│  │  14 tables · RLS on · no policies     │                   │
│  └───────────────────────────────────────┘                   │
│  ┌───────────────────────────────────────┐                   │
│  │  public/demo/*.mp3 (edge-tts Kannada) │                   │
│  │  /api/audio (DATA_DIR storage)        │                   │
│  └───────────────────────────────────────┘                   │
└──────────────────────────────────────────────────────────────┘
```

**Stack:** Next.js 15 · TypeScript · `@electric-sql/pglite` · `pg` · `bcryptjs` · HMAC session cookies · edge-tts (Kannada)

**No ORM. No UI framework. No external service required at runtime.**

---

## 📁 Project structure

```
swasthvaani/
├── src/
│   ├── app/
│   │   ├── page.tsx              # Sign in
│   │   ├── doctor/               # Visit list, visit workspace, server actions
│   │   ├── phc/                  # Clinic admin dashboard
│   │   ├── platform/             # Platform admin + support lookup
│   │   └── api/
│   │       ├── audio/            # Upload and stream visit audio
│   │       └── health/           # Bootstrap proof + key status
│   ├── lib/
│   │   ├── db.ts                 # Schema, seed, adapter (pglite + pg)
│   │   ├── auth.ts               # Sessions, role gates, audit
│   │   ├── redflags.ts           # Kannada + English red flag rules
│   │   ├── codes.ts              # Support codes (PHC, ADM, DR, PT, VS)
│   │   └── format.ts             # Masked phone, dates, audio URL helper
│   └── components/
│       └── Shell.tsx             # Topbar, nav, sign out
├── db/
│   ├── 001_schema.sql            # 14 tables, types, indexes, RLS lock
│   ├── 002_seed.sql              # One clinic, four accounts, three patients, one visit
│   └── 003_checks.sql            # Verification queries and support lookups
├── public/
│   ├── demo/                     # edge-tts Kannada clips (seg-1, seg-2, seg-3, plan)
│   └── mark.svg
├── Dockerfile                    # node:22-slim, standalone, multi-stage
├── docker-compose.yml            # Single service, port 3000, named volume
├── .env.example                  # Everything optional
└── README.md
```

~2,900 lines of application and SQL code.

---

## 🔐 Security model

- **Every table** has row-level security enabled with **no policies**. Nothing is readable with a public key.
- The server connects directly and scopes every query by `clinic_id` or `doctor_id` in code.
- **PHC admin** sees doctors and counts. Never clinical text.
- **Platform admin** sees codes and audit rows. Never patient content.
- **Patients** have no account. Their only surface is the chat.
- Audio lives behind an authenticated route, never a public URL.
- The app **never diagnoses** and **never suggests a medicine**. It organises what the patient said and relays what the doctor approved.

---

## 🏷️ Support codes

Every entity gets a quiet code in the footer. A phone call starts with one string that finds the right record.

| Entity | Format | Example |
|--------|--------|---------|
| Clinic | `PHC-nnnn` | `PHC-1042` |
| PHC Admin | `ADM-nnnn` | `ADM-1042` |
| Doctor | `DR-nnnn-nn` | `DR-1042-07` |
| Patient | `PT-XXXXXX` | `PT-7F3K9Q` |
| Visit | `VS-YYYYMMDD-nnnn` | `VS-20261125-0001` |

The patient code is **random and never derived from the phone number**.

---

## ⚙️ Optional settings

Copy `.env.example` to `.env` only if you want to change something. Everything is optional.

| Variable | When unset |
|----------|-----------|
| `DATABASE_URL` | Embedded Postgres in the data directory |
| `SESSION_SECRET` | Development default (fine for demo, not production) |
| `WHISPER_URL` | Transcript is typed or picked from scripted demo lines |
| `TELEGRAM_BOT_TOKEN` | Delivery is previewed in-app instead of sent |

`GET /api/health` returns the database mode, row counts, and which optional keys are present.

---

## 🎭 What is real, what is mocked

| Real | Mocked (labelled on screen) |
|------|---------------------------|
| Four roles with server-side checks | Transcription (typed or 3 scripted Kannada lines; `WHISPER_URL` optional) |
| Signed session cookies, bcrypt hashes | Kannada speech (browser voice, `lang="kn-IN"`; device dependent) |
| 14-table schema with RLS, seed on first run | Telegram delivery (recorded and previewed, not sent over network) |
| Consent gate before a visit exists | |
| Deterministic Kannada + English red flags | |
| Provenance: facts → utterances → audio | |
| Patient confirmation gate (DB-level) | |
| Delivery records, reminders, support codes | |

---

## 📊 Evidence base

| Source | Finding |
|--------|---------|
| Douglass et al., *Int J Emerg Med* 2021 | 106 Indian ED clinicians, avg 3.75 languages, **53% reported ≥1 critical incident** from poor communication |
| arXiv 2512.10967, Nov 2025 | Clinical ASR fails on code-mixed Kannada; error gaps by speaker role and gender |
| OPD studies | ~3 minute consultations with doctors |
| NHA, Nov 2026 | Chose EkaCare for ABDM Ambient AI Voice Scribe → **we deliberately do not build an ambient scribe** |

---

## 🚀 Launch plan

| Phase | Timeline | Target |
|-------|----------|--------|
| **1** | Month 1 | 2–3 PHCs near Tumakuru, 3–6 doctors, 10–20 patients. Success = ≥90% patients correctly repeat instructions via spoken teach-back. |
| **2** | Months 2–4 | District health officer + 2 medical colleges. 40 clinics, 150 doctors. PHC admin self-onboards. |
| **3** | Months 5–12 | Karnataka-wide, then Hindi and Telugu. Same provenance model, new language packs. |

---

## 📝 A note on Python

Not needed for this app. If you extend transcription to a local model, `faster-whisper` publishes wheels up to Python 3.12.

---

<div align="center">

**Built in 9 days for the Scaler × Wispr Flow hackathon.**
**Kannada first, because that is where the gap is worst.**

</div>
