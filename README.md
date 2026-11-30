# SwasthVaani

<div align="center">

<img src="public/banner.png" alt="SwasthVaani banner" width="820"/>

**Your words, our care.** A Kannada-first voice clinical desk and offline-ready patient companion app for rural Primary Health Centres. Recorded audio is linked to clinical facts for replay, and the doctor records confirmation before the care plan reaches the **SwasthVaani Patient App**.

[![Docker Compose](https://img.shields.io/badge/docker--compose%20up-2496ED?logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![No Keys Required](https://img.shields.io/badge/keys-none%20required-22c55e)](./.env.example)
[![Kannada First](https://img.shields.io/badge/language-Kannada%20first-b86f1c)](#the-idea)

</div>

---

## Objective (plain language)

Help a rural patient understand and remember her doctor's instructions by giving the doctor a traceable Kannada record, replaying linked audio during review, and showing a Kannada care-plan preview before the doctor records confirmation and marks it sent.

## Quick-start demo

```bash
git clone https://github.com/Kiran-bioinfo/SwasthVaani.git
cd SwasthVaani
docker compose up --build
```

> **First build takes a few minutes** (Node dependencies + the Next.js production build). The Kannada speech and translation models are **not** baked into the image, because that added several minutes to the build; the `asr` container downloads them in a background thread on first start and caches them in the `hf-cache` volume. The web app is usable immediately, `/health` reports `ready`, and a recording attempted before warm-up completes returns a clear "still warming up" message.
>
> For a stage demo where the very first recording must be instant, bake them once: `docker compose build --build-arg BAKE_MODELS=1 asr`.

Open **http://localhost:3000**. The app is designed to run in Docker Compose, and also starts outside Docker with an embedded database for local development. It starts with no required API keys, no `.env` file, and no billing account. Optional `DATABASE_URL` can point to an external Postgres (experimental; see risks/operational notes). Kannada speech-to-text and Kannada-to-English translation run in the local `asr` service that Compose starts beside the app (`ARTPARK-IISc/whisper-small-vaani-kannada` + `NLLB-200`, CTranslate2 `int8`, CPU only, no API key); `WHISPER_URL` already points at it.

Instead of relying on WhatsApp or Telegram, SwasthVaani delivers care plans to the **SwasthVaani Patient App** (an offline-ready companion app, featured as an upcoming mobile release and live-simulated in this demo at **`http://localhost:3000/patient`** and inside Step 3 of every visit).

The app seeds itself with one clinic, four staff accounts, three patients, one finished visit, and three patient inbox replies (including one danger-flagged message) so the inbox screen is not empty. The sign-in form is prefilled with `dr.arjun` / `swasth123`; other demo account names are shown as non-interactive chips.

| Step | Do this | What you should notice |
|------|---------|------------------------|
| 1 | Sign in as `dr.arjun`, open visit `VS-20261125-0001` | Three demo audio segments. The visit list shows only his own visits. |
| 2 | Press **Replay** on a fact with linked audio | You hear the linked audio segment. Demo clips in `public/demo/` are synthetic Kannada speech generated for the demo. |
| 3 | Delete a fact | It leaves the active briefing. For sent visits, an audit trace is kept; pre-send draft edits may not retain the same audit record. |
| 4 | Press **Play it in Kannada**, then **Doctor records confirmation**, then **Approve and send** | The send action stays locked until the doctor records confirmation and all red flags are acknowledged. |
| 5 | Try the **SwasthVaani Patient App** in Step 3 or open **`/patient`** full-screen | Playable Kannada voice plan, doctor-entered medicine cards, warning signs, one-tap confirmation, live patient reply (sends straight to `/doctor/inbox`), and the floating **Kannada Care Assistant (`ಸಹಾಯಕಿ`)** grounded strictly in the doctor's saved visit notes. |
| 6 | Open the doctor **Inbox** (`/doctor/inbox`) | Seeded patient replies plus any live reply sent from the Patient App simulation appear here, with automatic red-flag danger highlighting. |
| 7 | Sign out, sign in as `phc1042` (`/phc`), then as `admin` (`/platform`) | Adding a doctor on `/phc` or opening a clinic on `/platform` immediately displays a confirmation banner with the newly assigned staff/clinic code and username ready for sign-in. Support lookup locates records by code while redacting patient names. |

**Demo accounts** (all password `swasth123`): `dr.arjun` (doctor), `dr.meena` (doctor), `phc1042` (PHC admin), `admin` (platform admin). A support code is a short lookup key (e.g., clinic, staff, patient, or visit code like `VS-20261125-0001`) used to locate a record. Visit URLs use the visit code (for example `/doctor/visit/VS-20261125-0001`); older UUID visit links still resolve.

---

## The problem

A consultation in a rural Primary Health Centre (PHC) is often very short. The patient may speak Kannada with English words mixed in — *sugar, BP, tablet, fever*. The doctor may have limited local-language fluency. Advice leaves the room as speech, then gets written in English into a record the patient cannot easily read. Low literacy and language mismatch can lead to medication errors.

**Baseline (context, not a measured baseline for this repo):** Paper-based or English-first records at rural PHCs may provide no audio provenance and no patient-facing Kannada playback. Consultations can be short, and language/literacy mismatch can make discharge instructions hard to repeat. Evidence for medication-communication risk should be cited carefully before external use; see the evidence table below.

## The idea

A doctor records the consultation. The system turns it into an English briefing. Facts can carry a source chip — heard from the patient, inferred, or added by the doctor. When linked audio exists, Replay plays the linked audio segment.

When the visit is over, the doctor plays the care plan back in Kannada on a phone preview. The doctor records confirmation before marking the plan sent. In this demo, confirmation is a doctor attestation ("She confirmed by voice"), not patient voice capture.

> **A doctor sees facts. A patient sees a plan. Linked audio supports review where it exists.**

---

## What makes it different

| Aspect | What it means in this demo |
|:--|:--|
| **Linked audio, not just a summary** | A text summary can flatten the patient out of the record. Here, facts can point back to a recorded segment. When linked audio exists, the doctor can replay that segment. |
| **Red flags in two languages** | Chest pain, breathlessness, burning on passing urine — fixed word-matching rules run on Kannada and English transcript text without a model. They can still miss symptoms that were never transcribed. |
| **An explicit confirmation gate** | The send action is locked until the doctor records confirmation. In this demo, that confirmation is doctor attestation ("She confirmed by voice"), not patient voice capture or phone-number verification. |
| **No OTP in the demo preview** | The phone preview shows a simple confirmation button. OTP/number verification is not implemented in this demo. |
| **Scoped data access** | RLS is enabled with no policies; the server role bypasses RLS, so clinic/doctor scoping in application code is the active control. The app does not generate diagnoses or medicine suggestions; medicine cards show doctor-entered or seeded medicines. |

---

## Architecture

```text
Audio/typed input -> transcript text -> facts -> doctor review -> red-flag rules -> Kannada plan preview -> doctor confirmation -> delivery record/preview
```

| Layer | How it is built |
|-------|-----------------|
| **Web** | Next.js 16 (App Router) + React 19 + TypeScript. Server-rendered pages, server actions for most data mutations; audio upload uses `POST /api/audio`. |
| **Database** | Embedded PGlite (Postgres in WASM) by default. In Docker, `DATA_DIR=/data`, database persists to `/data/pg`, audio to `/data/storage`, and session secret to `/data/.session_secret`. Optional external Postgres via `DATABASE_URL` is experimental (migration/seed/TLS/backup behavior needs review before production use). Raw SQL, no ORM. Schema auto-migrates and seeds on first run. |
| **Auth** | HMAC-signed session cookies, bcrypt password hashes, three staff roles (platform_admin, phc_admin, doctor). Patients are records with no account. |
| **Storage** | Uploaded audio files are stored under `DATA_DIR/storage` and served via authenticated `/api/audio`. Demo clips under `public/demo/` are static assets. |
| **Speech** | Recording a patient answer sends the clip to the local `asr` service: `whisper-small-vaani-kannada` (CTranslate2 int8) transcribes Kannada, `NLLB-200` int8 translates it to English, and a rule layer normalises rural and code-mixed clinical Kannada. Typed input still works. Kannada playback uses browser `speechSynthesis` (`lang="kn-IN"`) where available. |
| **Patient App & Delivery** | Replaces WhatsApp/Telegram with the **SwasthVaani Patient App** (offline-ready companion app, upcoming mobile release). Simulated live in Step 3 and at `/patient` with playable Kannada audio, medicine cards, floating doctor-grounded Kannada assistant (`ಸಹಾಯಕಿ`), and `POST /api/patient/reply` pushing live replies into `/doctor/inbox`. |
| **Deployment** | Two Docker services (`app` on port `3000`, `asr` on internal port `8000` / host `8010`). `docker compose up --build` starts everything with zero API keys. |

---

## What is real, what is mocked

| Aspect | Real | Mocked / limited |
|:--|:-----|:-------|
| **Pipeline** | Three staff roles with server-side checks (platform_admin, phc_admin, doctor). Patients have no account. Audio files are stored. Facts, provenance chips, and care plans are stored in DB. | Facts come from rule-based extraction over the transcript (`src/lib/extractor.ts`), not from a model. Seeded demo facts also exist. |
| **Speech** | Typed input or 3 scripted Kannada demo lines, used as a fallback when the ASR container is unavailable. Browser `speechSynthesis` may play Kannada (`lang="kn-IN"`) depending on device/browser. | Replay plays the linked audio segment, not exact word-level timestamps. |
| **Delivery & Patient App** | Interactive SwasthVaani Patient App simulation (`/patient` & Step 3), live patient replies saved to `inbound_messages` with danger-flag detection, and offline doctor-grounded Kannada assistant (`ಸಹಾಯಕಿ`). | Native offline Android/iOS companion app packaging is an upcoming roadmap release; the demo simulates the patient phone surface in-browser. |
| **Safety** | Confirmation gate, red-flag rules, audit/deletion behavior for sent visits, delivery records, reminders, and support codes exist in code/DB. | Confirmation is doctor attestation, not patient voice capture. Red-flag rules run on transcript text only. |

> **The app should not make up facts.** In this demo, facts come from rule-based extraction over the transcript, from seeded demo data, or from doctor actions; verify behavior before making stronger claims.

---

## Goals & Non-Goals

**Goals.** Keep recorded audio linked to facts where audio exists. Require an explicit confirmation step before marking a plan sent. Catch red-flag symptoms with deterministic transcript rules. Run the demo on one laptop with `docker compose up --build`. Keep the doctor workflow understandable in a short visit.

**Non-Goals.** No diagnosis. No app-generated medicine suggestions (medicine cards display doctor-entered or seeded data). No ambient AI voice scribe in this demo. No OTP flow. No multi-language MVP beyond Kannada; other languages are not designed for yet.

---

## Alternatives Considered

| Alternative | Why it was rejected for this demo |
|:------------|:--------------------|
| **Translation-only app** (Kannada -> English text) | Loses linked audio. A translation gives words, not replayable evidence. |
| **Cloud-only SaaS with external DB** | Conflicts with the no-paid-API/no-cloud-credit demo constraint and makes judge setup harder. An external Postgres option exists, but it is experimental and not production-hardened. |
| **Ambient AI scribe** (auto-listen, auto-summarise) | This demo focuses on review, confirmation, and patient-facing plan preview, not ambient scribing. Any comparison to NHA/EkaCare should include a specific source before being used as a strong claim. |
| **Typed summary, no audio** | Faster to build, but removes replay/provenance. The source chip becomes a label with nothing behind it. |

---

## The evidence

| Claim | Source | Finding | Notes |
|:------|:-------|:--------|:------|
| Medication errors at discharge | Douglass et al., *BMC Health Services Research*, 2022, n=106 | 53.64% of patients had >=1 discrepancy; pharmacist-led follow-up resolved them. | Use as motivation for medication-communication risk; not a SwasthVaani outcome study. |
| Voice beats text in low literacy | *JMIR Formative Research*, 2025; peer-reviewed study, 2024 | Voice assistants preferred by older, lower-education, chronic-condition users. | Add DOI/URL before external submission if possible. |
| Time pressure in PHC consults | Estimate / needs citation | Consultations can be very short, leaving little time for a second explanation. | Replace with a named study and setting. |
| The scribe lane is taken | NHA / EkaCare, ABDM Microsite (citation needed) | Public reporting describes NHA selecting EkaCare for ambient scribe work. | Verify with primary source URL before using as a strong claim. |
| Code-mixed speech is the real input | Bhasha-Abhijnaanam, arXiv 2512.10967, Dec 2025 | Code-mixed Kannada-English is a distinct recognition problem. | Verify exact venue/placement details before external submission. |

---

## Risks & Mitigations

| Risk | Impact | Mitigation / current state |
|:-----|:-------|:-----------|
| **STT accuracy on code-mixed Kannada** | Wrong transcript -> wrong fact | Local `whisper-small-vaani-kannada` plus a Kannada normalisation layer for rural and code-mixed speech; the doctor reviews and edits every fact before send. Red-flag rules are word-matching over the transcript, so a poor transcript can miss a flag. |
| **Browser TTS device variability** | Kannada voice may be missing or low quality | `speechSynthesis` lang `kn-IN` is best-effort. Replay is available when a segment has stored audio; typed segments may have no audio. |
| **Single embedded Postgres (PGlite)** | Not suited for multi-clinic concurrent writes | Sufficient for demo/single-machine use. `DATABASE_URL` external Postgres path exists but is experimental and needs migration/TLS/backup review. |
| **Access-control correctness** | A missed scope check leaks data across clinics | RLS is enabled with no policies; server role bypasses RLS. Active control is code-scoped queries and role checks. This needs careful review before production use. |
| **Confirmation bypass / misrepresentation** | Plan marked sent without proper patient understanding | `approveAndSend` checks `care_plans.confirmed_by_patient` via `canSendCarePlan`. In demo this is doctor attestation, not patient voice capture or plan-version binding. |
| **Data retention / privacy** | Patient audio and health data on disk | Demo data is stored locally under `DATA_DIR` (Docker: `/data`). No Telegram network send in demo. Retention, backup/restore, and third-party egress policies are not production-ready. |

---

## Where this goes

| Phase | Who it reaches | What has to be true before it ships |
|:------|:---------------|:------------------------------------|
| **Now — single PHC pilot** | 2-3 clinics near Tumakuru, ~10-20 patients | A doctor can finish a visit in a reasonable time. Patients can repeat key medicine instructions back. Critical incidents are tracked and reviewed. |
| **Next — multi-clinic** | 10-15 clinics, 50+ doctors, shared PHC admin | Kannada flow validated first. Audit log export. Backup/restore tested. Access control and secret handling reviewed. |
| **Later — public health** | Wider rollout | Offline-first on low-end Android, identity/integration work, and independent clinical safety review. Additional languages are not designed for yet. |

---

## Success metrics (aspirational pilot targets)

| Metric | Phase 1 target | How it could be measured |
|:-------|:---------------|:-------------------------|
| **Visit completion time** | <=5 min median (target) | Timestamp delta: visit created -> care plan marked sent |
| **Patient comprehension** | >=80% can repeat key instructions (target) | Post-visit callback with defined script: medicine, timing, warning sign |
| **Provenance coverage** | 100% of stored facts have a source chip | DB constraint/check: `source` is NOT NULL on `facts` |
| **Confirmation integrity** | 0 plans marked sent without confirmation | Server/DB invariant: `approveAndSend` rejects unless `confirmed_by_patient` is true |
| **Red-flag recall** | >=90% on seeded red-flag phrases (target) | Scripted test suite against `redflags.ts` with defined phrase set |

Phase 2/3 targets should define denominators, collection windows, attribution method, and incident taxonomy before being treated as commitments.

---

## Cost (rough prototype estimates)

| Item | Demo / Pilot | Phase 2 rough estimate |
|:-----|:-------------|:-----------------------|
| **Compute** | $0 on an existing laptop; small VPS cost varies by provider | Small VPS per clinic cluster; estimate pending workload measurement |
| **Database** | $0 embedded PGlite for demo | Managed Postgres cost varies if adopted |
| **Speech (Whisper)** | $0: self-hosted in the `asr` container on local CPU | Self-hosted or paid API cost depends on deployment choice |
| **TTS** | $0 browser `speechSynthesis` where available | Browser-native where available; device quality varies |
| **Messaging (Telegram)** | $0 in demo because no Telegram send is wired | Telegram/WhatsApp API costs depend on chosen channel and volume |
| **Storage** | Local disk; per-visit audio size depends on recording length/format | Object-storage cost depends on retention and volume |

Phase 1 demo is designed for no paid API/cloud-credit requirement. Validate all cost and resource estimates before external commitments.

---

## Operational notes

**Data directory.** In Docker, `DATA_DIR=/data`. The database lives in `/data/pg`, uploaded audio in `/data/storage`, and the session signing secret in `/data/.session_secret`. The Docker named volume `swasthvaani-data` mounts `/data`. Backups should include the full `DATA_DIR`. Copying a live database directory can be inconsistent; prefer stopping the container or taking a consistent DB export before backup.

**Demo accounts.** All passwords are `swasth123`. The seed script creates them on first run and is idempotent; re-running `docker compose up --build` is safe. For a clean reset, use `docker compose down -v`.

**Demo mode boundary.** This repo is a local demo with preview-only delivery and doctor attestation. Clinical deployment would require a separate consent/delivery design, verified egress, secret management, access-control review, backup/restore testing, and clinical safety review.

**Supported platforms.** Any machine that runs Docker and Docker Compose v2. Expected on Linux and macOS; Windows via WSL2. No GPU, no external paid service, no required API key for the demo. Node 22+ is relevant only for development tooling; the app runtime requires Docker because of the `/.dockerenv` guard.

---

<div align="center">

*Built for the Scaler × Wispr Flow Hackathon, 2026 — Healthcare track.*

</div>
