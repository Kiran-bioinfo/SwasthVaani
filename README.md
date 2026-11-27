<div align="center">

<img src="public/banner.png" alt="SwasthVaani" width="820"/>

**A Kannada voice assistant for rural clinics.** The patient's own voice stays attached to every line of the record, and the care plan goes home as a voice note she has heard and agreed to.

[![Docker](https://img.shields.io/badge/docker--compose%20up-2496ED?logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![No Keys Required](https://img.shields.io/badge/keys-none%20required-22c55e)](./.env.example)
[![Kannada](https://img.shields.io/badge/language-Kannada%20first-b86f1c)]()
[![License](https://img.shields.io/badge/license-MIT-0d5b52)]()

</div>

---

## The 60-second demo

```bash
git clone https://github.com/Kiran-bioinfo/SwasthVaani.git
cd SwasthVaani
docker compose up --build
```

Open **http://localhost:3000**. No API keys, no `.env` file, no external database. The app seeds itself with one clinic, four accounts, three patients, and one finished visit. The sign-in screen has buttons that fill in the demo accounts, so nobody types during a demo.

| Step | Do this | What you should notice |
|------|---------|------------------------|
| 1 | Sign in as `dr.arjun`, open visit `VS-20261125-0001` | Three Kannada audio segments. The visit list shows only his own visits. |
| 2 | Press **Replay** on any fact in the briefing | You hear the exact seconds of her voice that the fact came from. |
| 3 | Delete a fact | It leaves the briefing, but the audit log keeps the trace. |
| 4 | Press **Play it in Kannada**, then **Approve and send** | The send button stays locked until she confirms by voice. |
| 5 | Look at the phone preview on the right | Voice note, medicine cards, warning signs, a recheck reminder. |
| 6 | Sign in as `phc1042`, then as `admin` | The clinic admin sees counts only. The platform admin finds any record with one support code, but never sees patient content. |

---

## The problem

A consultation in a rural PHC lasts about three minutes. The patient speaks Kannada with English words mixed in — *sugar, BP, tablet, fever*. The doctor was posted there eight months ago, trained in Hindi, with market-level Kannada. The advice leaves the room as speech, then gets written in English into a record she cannot read. She nods, goes home, recognises her tablets by strip colour, and takes a double dose.

> **53%** of Indian emergency clinicians reported at least one critical incident in the past year where poor communication played a part. *(Douglass et al., Int J Emerg Med 2021)*

The failure is not a missing translation. It is a record nobody can trace and a plan nobody can repeat.

## The idea

Keep her words in the record. Every line of the English briefing carries a chip — *heard from the patient, inferred, or added by the doctor* — and one tap replays the exact seconds of audio it came from. If the doctor doubts a line, he does not re-read a summary. He listens to her.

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
| **Locked-down data** | Row-level security is on for all 14 tables, with no public policies. Each query is scoped by clinic or doctor in code. The app never diagnoses and never suggests a medicine. |

## What is real, what is mocked

| Real | Mocked (labelled on screen) |
|------|----------------------------|
| Four roles with server-side checks | Transcription (typed, or 3 scripted Kannada lines; `WHISPER_URL` optional) |
| Signed session cookies, bcrypt hashes | Kannada speech (browser voice, `lang="kn-IN"`; device dependent) |
| 14-table schema with RLS, seeded on first run | Telegram delivery (recorded and previewed, not sent over the network) |
| Consent gate, red flags, audio provenance, delivery records, reminders, support codes | |

## The evidence

| Source | Finding |
|--------|---------|
| Douglass et al., *Int J Emerg Med* 2021 | 106 Indian ED clinicians spoke on average 3.75 languages; **53% reported at least one critical incident** linked to poor communication |
| arXiv 2512.10967, Nov 2025 | Clinical speech-to-text fails on code-mixed Kannada, with error gaps by speaker role and gender |
| OPD studies | Consultations run about three minutes |
| NHA, Nov 2026 | National Health Authority picked EkaCare for an ambient AI voice scribe — which is why this project deliberately does not build one |

## Where this goes

| Phase | When | Target |
|-------|------|--------|
| 1 | Month 1 | 2–3 PHCs near Tumakuru, 3–6 doctors, 10–20 patients. Success means 9 out of 10 patients can correctly repeat their instructions back. |
| 2 | Months 2–4 | District health officer and 2 medical colleges. 40 clinics, 150 doctors. |
| 3 | Months 5–12 | Karnataka-wide, then Hindi and Telugu with the same model. |

---

<div align="center">

*The record should be in her words, not someone's summary.*

</div>
