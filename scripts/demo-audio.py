"""Generate the Kannada demo clips used by the seeded visit.

Run once, with network access, from the project root:

    python scripts/demo-audio.py

It writes MP3 files into public/demo/. The clips are synthetic speech, not a
real patient's voice. The seed data labels them as demo clips, and the README
says the same.

Requires: pip install edge-tts
"""

import asyncio
from pathlib import Path

import edge_tts

VOICE = "kn-IN-SapnaNeural"
RATE = "-12%"

CLIPS = {
    # The three patient segments in the seeded visit, in order.
    "seg-1.mp3": (
        "ನನಗೆ ಹೊಟ್ಟೆ ನೋವು ಇದೆ, ಮೂರು ದಿನ ಆಯಿತು. ತಿಂದ ಮೇಲೆ ಜಾಸ್ತಿ ಆಗುತ್ತೆ. "
        "ಸಕ್ಕರೆ ಟ್ಯಾಬ್ಲೆಟ್ ತಗೊಳ್ತಿದ್ದೀನಿ."
    ),
    "seg-2.mp3": "ವಾಂತಿ ಆಗಿಲ್ಲ. ಜ್ವರ ಇಲ್ಲ.",
    "seg-3.mp3": "ಹೌದು, ಅರ್ಥ ಆಯಿತು.",
    # The plan voice note that lands on her phone.
    "plan.mp3": (
        "ಹಗುರವಾದ ಆಹಾರ ತಿನ್ನಿ. ಓಆರ್ ಎಸ್ ಕುಡಿಯಿರಿ. ಸಕ್ಕರೆ ಮಾತ್ರೆ ಮುಂದುವರಿಸಿ. "
        "ನೋವು ಮುಂದುವರಿದರೆ ಮೂರು ದಿನದಲ್ಲಿ ಮತ್ತೆ ಬನ್ನಿ."
    ),
}


async def main() -> None:
    out = Path(__file__).resolve().parent.parent / "public" / "demo"
    out.mkdir(parents=True, exist_ok=True)
    for name, text in CLIPS.items():
        target = out / name
        communicate = edge_tts.Communicate(text, VOICE, rate=RATE)
        await communicate.save(str(target))
        print(f"{name}: {target.stat().st_size} bytes")


if __name__ == "__main__":
    asyncio.run(main())
