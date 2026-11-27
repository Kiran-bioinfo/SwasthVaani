# SwasthVaani

A doctor-owned voice assistant for rural PHCs in Karnataka. The patient speaks Kannada, the doctor reviews a short English briefing where every line replays the patient's own audio, and the patient leaves with a Kannada voice note and a recheck reminder.

Built for the Scaler × Wispr Flow hackathon, healthcare track.

## Start it

```bash
docker compose up --build
```

Then open http://localhost:3000.

No keys, no `.env`, no external database. The first request creates an embedded Postgres inside the container and seeds one clinic, four accounts, three patients and one finished visit. The app opens on the sign-in screen with a working demo account already filled in.

Stop with `Ctrl+C`. To wipe the database and start fresh:

```bash
docker compose down -v
```

### Without Docker

Needs Node 22 or later.

```bash
npm install
npm run dev
```

Same result on http://localhost:3000.

## Sign in

All passwords are `swasth123`.

| Role | Username | Sees |
|---|---|---|
| Doctor | `dr.arjun` | only his own visits |
| Doctor | `dr.meena` | only her own visits |
| PHC admin | `phc1042` | doctors and counts in PHC-1042, never clinical text |
| Platform admin | `admin` | every clinic, support lookup, audit log |

The sign-in screen has buttons that fill these in, so nobody has to type them during a demo.

## A three minute walkthrough

1. Sign in as `dr.arjun`. The visit list shows one open visit and one sent visit for the Tumakuru clinic.
2. Open `VS-20261125-0001`. On the left is what the patient said, in three separate segments, each with its own audio player.
3. Under **What the app understood**, every fact carries a chip showing whether it was heard, inferred or entered by the doctor. **Replay** plays the exact audio the fact came from. Delete a fact and it disappears from the briefing.
4. **Follow up** holds the questions the app wants to ask next, written for this complaint.
5. **The plan** has the doctor's advice in English and Kannada. **Play it in Kannada** speaks it aloud. **She confirmed by voice** unlocks **Approve and send**, and the button stays disabled until both a plan and a confirmation exist.
6. The right column is the patient's phone: a Kannada voice note, the medicines as cards, the warning signs, a handshake button that reads `ಹೌದು, ಇದು ನಾನು` (yes, this is me), the support code and the recheck reminder.
7. Sign out and sign in as `phc1042`. There are doctor counts and patient counts, and no clinical text anywhere.
8. Sign out and sign in as `admin`. Paste `PT-7F3K9Q` or `DR-1042-07` into the support lookup to see how a phone call gets routed.

To start a new visit, use the form on the doctor home page. It asks for a name and a 10 digit number, shows the number masked, and refuses to continue without consent.

## What is real, what is mocked

Real:

- four roles with server side checks on every page and every action
- signed session cookies, bcrypt password hashes, audit log on login and on send
- a full schema of 14 tables, seeded on first run, row level security on with no policies
- consent captured before a visit exists
- deterministic red flag rules that read Kannada and English, so a red banner does not depend on transcription quality
- provenance: facts point at the utterance they came from and the audio replays
- the confirmation gate. A plan cannot be sent until the patient has confirmed it
- delivery records, reminders and support codes

Mocked, and labelled as such on screen:

- **Transcription.** You type or pick the transcript. Three scripted Kannada lines sit next to the recorder for the demo. Set `WHISPER_URL` to point at a local faster-whisper service and the same field can be filled from audio.
- **Kannada speech playback.** It uses the browser voice with `lang="kn-IN"`. On a machine without a Kannada voice installed it falls back to whatever voice the browser has.
- **Telegram delivery.** The delivery is recorded and previewed in the phone column instead of sent over the network. Set `TELEGRAM_BOT_TOKEN` and the message can be pushed by the same code path.

## How it is built

- Next.js 15 App Router, TypeScript, server actions, handwritten CSS
- `@electric-sql/pglite` for the embedded Postgres, `pg` when `DATABASE_URL` is set
- bcryptjs for passwords, Node's HMAC for the session cookie
- no ORM, no UI framework, no external service required at runtime

```
src/
  app/
    page.tsx              sign in
    doctor/               visit list, visit workspace, server actions
    phc/                  clinic admin
    platform/             platform admin and support lookup
    api/audio             upload and stream visit audio
    api/health            one line proving the database bootstrapped
  lib/
    db.ts                 schema, seed, adapter
    auth.ts               sessions and role gates
    redflags.ts           Kannada and English red flag rules
db/                       schema, seed and check queries
```

About 2,900 lines of application and SQL code.

## Data and safety

- Every table has row level security enabled and no policies, so nothing is readable with a public key. The server talks to the database directly and scopes every query by clinic or doctor in code.
- Patients have no account and no login. Their only surface is the chat.
- Audio is stored under the data directory with a path check, not on a public URL.
- The app never diagnoses and never suggests a medicine. It organises what the patient said and relays what the doctor approved.
- Before any real patient data goes in, the database needs to move to an India region and the retention policy needs a review. The prototype ships with fictional seed data only.

## Codes

| Entity | Format | Example |
|---|---|---|
| Clinic | `PHC-nnnn` | `PHC-1042` |
| PHC admin | `ADM-nnnn` | `ADM-1042` |
| Doctor | `DR-nnnn-nn` | `DR-1042-07` |
| Patient | `PT-XXXXXX` | `PT-7F3K9Q` |
| Visit | `VS-YYYYMMDD-nnnn` | `VS-20261125-0001` |

The patient code is random and never derived from the phone number. Every screen shows the code quietly in the footer, so a support call starts with one string that finds the right record.

## Optional settings

Copy `.env.example` to `.env` only if you want to change something. Everything there is optional and the app starts with none of it.

| Variable | Effect when unset |
|---|---|
| `DATABASE_URL` | embedded Postgres in the data directory |
| `SESSION_SECRET` | development default, fine for a demo, not for production |
| `WHISPER_URL` | transcript is typed or picked from the demo lines |
| `TELEGRAM_BOT_TOKEN` | delivery is previewed in the app instead of sent |

`GET /api/health` returns the database mode, a few row counts, and which optional keys are present. Useful when someone says "it started but the page is empty".

## A note on Python

Not needed for this app. If you extend the transcription to a local model, `faster-whisper` publishes wheels up to Python 3.12.
