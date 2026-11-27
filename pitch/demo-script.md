# Demo video, three minutes

Public or unlisted on YouTube. Hard limit is 3:00, so record at 2:50 and stop.

## Before you press record

- Turn on Do Not Disturb. Close Slack, WhatsApp and anything that can pop a notification.
- Record at 1920x1080, browser zoom 100%, one window only.
- Start signed out on http://localhost:3000 so the first frame is the sign-in screen.
- Have the visit page already open in a second tab, so a slow load does not eat the clock.
- Say the numbers once each. Do not read the UI aloud word for word.

## Script

**0:00 to 0:20. The problem.**

Screen: the sign-in page, or a photo of a PHC corridor if you have one.

> "A consultation in a rural PHC lasts about three minutes. The patient speaks Kannada. The doctor may have been posted here eight months ago and speaks some Kannada. The advice leaves the room as speech, gets written in English, and the patient cannot read it. She nods, goes home, and takes the tablet twice. SwasthVaani keeps the patient's own words attached to every line of the record, and sends the plan back in her language."

**0:20 to 0:35. Sign in as the doctor.**

Action: sign in as `dr.arjun`. Point at the visit list.

> "This is the doctor's day. One open visit, one already sent. He owns this clinic's data and sees only his own patients."

**0:35 to 1:15. Provenance.**

Action: open `VS-20261125-0001`. Scroll the three segments. Press play on one. Then press Replay on a fact.

> "She spoke in three separate turns, so each turn is a separate clip. The English briefing on the right is built only from what she said. Every fact carries a chip: heard, inferred, or added by the doctor. Press Replay and you hear the exact seconds the fact came from. This is the whole idea. The record does not just sound fluent, it can be checked."

**1:15 to 1:35. Correction and follow up.**

Action: delete one fact. Then hover the follow-up questions.

> "If a line is wrong, he deletes it. It leaves the briefing, and the audit log keeps the trace. The questions below are the gaps the app noticed: how bad, since when, what has she already taken."

**1:35 to 2:15. The plan, in her language.**

Action: show advice fields, press **Play it in Kannada**, then **She confirmed by voice**, then **Approve and send**.

> "He records his advice. Before anything is sent, the app speaks it back to her in Kannada and asks her to confirm. The send button stays locked until she does. That gate is deliberate: nothing reaches her phone that she has not heard and agreed to."

**2:15 to 2:35. What lands on her phone.**

Action: point at the phone column, the voice note bubble, medicine cards, warning signs, handshake button, recheck card.

> "She gets a voice note she can replay for her son, the medicines as cards instead of a prescription she cannot read, the warning signs, and a reminder before the recheck. The handshake button confirms the number belongs to her, without asking a 61 year old to read an OTP."

**2:35 to 2:50. The admin side.**

Action: sign in as `phc1042`, show counts, then `admin` and search `PT-7F3K9Q`.

> "The clinic admin sees doctors and counts, never clinical text. The platform admin can find any record from one quiet support code, so a phone call starts with an answer instead of a search."

**2:50 to 3:00. Close.**

> "Built in nine days. Docker compose up, no keys needed, seeded with a demo clinic. Kannada first, because that is where the gap is worst."

## If you run long

Cut the admin section first, then the follow-up questions. Never cut the Replay moment or the confirmation gate. Those two are the product.

## Recording

Windows: `Win + G` for the built-in recorder, or OBS if it is already installed. Record two takes and keep the better one. Upload unlisted, paste the link into the submission form.
