from contextlib import asynccontextmanager
import array
import math
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import wave

import ctranslate2
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from faster_whisper import WhisperModel
from huggingface_hub import snapshot_download
from pydantic import BaseModel
from transformers import AutoFeatureExtractor, AutoTokenizer

ASR_HF_MODEL = "ARTPARK-IISc/whisper-small-vaani-kannada"
ASR_CT2_DIR = "/root/.cache/huggingface/ct2-vaani-kn"

NLLB_TOKENIZER_ID = "facebook/nllb-200-distilled-600M"
NLLB_PREQUANT_ID = "JustFrederik/nllb-200-distilled-600M-ct2-int8"
NLLB_LOCAL_CT2_DIR = "/root/.cache/huggingface/ct2-nllb-600m"

CPU_THREADS = min(4, max(2, os.cpu_count() or 4))

_asr_model: WhisperModel | None = None
_mt_translator: ctranslate2.Translator | None = None
_mt_tokenizer = None

# Models load in a background thread so uvicorn starts serving immediately.
# /health reports readiness and /transcribe answers 503 while loading, which the
# web app surfaces as "still warming up".
_ready = threading.Event()
_engine_lock = threading.Lock()
_warm_thread: threading.Thread | None = None


class CompatConverter(ctranslate2.converters.TransformersConverter):
    def load_model(self, model_class, model_name_or_path, **kwargs):
        if "dtype" in kwargs:
            kwargs["torch_dtype"] = kwargs.pop("dtype")
        return model_class.from_pretrained(model_name_or_path, **kwargs)


def ensure_asr_ct2() -> str:
    if os.path.exists(os.path.join(ASR_CT2_DIR, "model.bin")):
        return ASR_CT2_DIR

    os.makedirs(ASR_CT2_DIR, exist_ok=True)
    tok_dir = tempfile.mkdtemp(prefix="vaani_tok_")
    try:
        fast_tok = AutoTokenizer.from_pretrained("openai/whisper-small")
        fast_tok.save_pretrained(tok_dir)
        fe = AutoFeatureExtractor.from_pretrained(ASR_HF_MODEL)
        fe.save_pretrained(tok_dir)
        CompatConverter(ASR_HF_MODEL).convert(ASR_CT2_DIR, quantization="int8", force=True)
        for fn in ("tokenizer.json", "preprocessor_config.json", "vocabulary.json"):
            src = os.path.join(tok_dir, fn)
            if os.path.exists(src):
                shutil.copy2(src, os.path.join(ASR_CT2_DIR, fn))
    finally:
        shutil.rmtree(tok_dir, ignore_errors=True)
    return ASR_CT2_DIR


def ensure_nllb_ct2() -> str:
    if os.path.exists(os.path.join(NLLB_LOCAL_CT2_DIR, "model.bin")):
        return NLLB_LOCAL_CT2_DIR
    return snapshot_download(NLLB_PREQUANT_ID)


def get_engines():
    global _asr_model, _mt_translator, _mt_tokenizer
    with _engine_lock:
        if _asr_model is None:
            asr_dir = ensure_asr_ct2()
            _asr_model = WhisperModel(
                asr_dir,
                device="cpu",
                compute_type="int8",
                cpu_threads=CPU_THREADS,
            )
        if _mt_translator is None or _mt_tokenizer is None:
            nllb_dir = ensure_nllb_ct2()
            try:
                _mt_tokenizer = AutoTokenizer.from_pretrained(
                    NLLB_TOKENIZER_ID,
                    src_lang="kan_Knda",
                    local_files_only=True,
                )
            except Exception:
                _mt_tokenizer = AutoTokenizer.from_pretrained(NLLB_TOKENIZER_ID, src_lang="kan_Knda")
            _mt_translator = ctranslate2.Translator(
                nllb_dir,
                device="cpu",
                compute_type="int8",
                inter_threads=1,
                intra_threads=CPU_THREADS,
            )
    return _asr_model, _mt_translator, _mt_tokenizer


def _warm_engines() -> None:
    started = time.perf_counter()
    try:
        get_engines()
        _ready.set()
        print(f"[ASR] engines warm in {time.perf_counter() - started:.2f}s", flush=True)
    except Exception as exc:  # noqa: BLE001 - never kill the server over a warm-up failure
        print(f"[ASR] warm-up failed: {exc}", flush=True)


def start_warmup() -> None:
    """Load models in the background, once at a time."""
    global _warm_thread
    if _ready.is_set():
        return
    if _warm_thread is not None and _warm_thread.is_alive():
        return
    _warm_thread = threading.Thread(target=_warm_engines, name="warmup", daemon=True)
    _warm_thread.start()


ANATOMY = (
    r"(?:ಹೊಟ್ಟೆ|ತಲೆ|ಬೆನ್ನು|ಕಾಲು|ಕಾಲ್|ಕಾಲ|ಕೈ|ಮಂಡಿ|ಕೀಲು|ಸೊಂಟ|ಕುತ್ತಿಗೆ|ಭುಜ|ಎದೆ|ಗಂಟಲು|ಕಣ್ಣು|ಕಿವಿ|ಹಲ್ಲು|ಮೈ|ಪಾದ|ಬೆರಳು)"
)


def normalize_spoken_clinical_kn(text: str) -> tuple[str, str]:
    """
    Normalizes spoken/colloquial Karnataka clinic speech into:
      1) display_kn: clean, natural Kannada preserving everything the patient said
      2) mt_kn: clause-segmented formal clinical Kannada so NLLB produces accurate medical English
    """
    s = text.strip()
    if not s:
        return "", ""

    # 1. Strip ASR vocal hesitation fillers
    s = re.sub(r"(?:^|\s)(?:ಆಹ್ಹ್|ಅಹ್ಹ್|ಆಆ|ಉಮ್|ಹ್ಮ್)(?=\s|$)", " ", s)

    # 2. Clean spoken greetings & honorific phonetic variants
    s = re.sub(
        r"^(?:ಅಲೋ|ಹೆಲವು|ಹೆಲೋ|ಹೆಲೋಸೆಟ್|ಹಲೋ)\s*(?:ಶೇತ್|ಸರ್|ಸಾರ್)?\s*ನಮಸ್ಕಾರ\b",
        "ಹಲೋ ಸರ್, ನಮಸ್ಕಾರ.",
        s,
    )
    s = re.sub(r"^(?:ಅಲೋ|ಹೆಲವು|ಹೆಲೋ|ಹಲೋ)\s+(?:ಶೇತ್|ಸರ್|ಸಾರ್)\b", "ಹಲೋ ಸರ್.", s)
    s = re.sub(r"^(?:ಅಲೋ|ಹೆಲವು|ಹೆಲೋ|ಹಲೋ)\s+(?:ಡಾಕ್ಟರ್|ಮೇಡಂ)\b", "ಹಲೋ ಡಾಕ್ಟರ್.", s)
    s = re.sub(r"^ನಮಸ್ಕಾರ\s+(?:ಡಾಕ್ಟರ್|ಸರ್|ಸಾರ್|ಮೇಡಂ)\b", "ನಮಸ್ಕಾರ ಡಾಕ್ಟರ್.", s)

    # 3. Spoken self-introductions ("ನನಗೆ ಲಕ್ಷ್ಮಿ ಅಂತ" / "ನಾನು ರಮೇಶ್ ಅಂತ" / "ಹಸು ಕಿರಾಣ ಅಂತ")
    s = re.sub(
        r"(?:ನನ್ನ\s+ಹೆಸರು|ನನಗೆ|ನಾನು|ನಮ್ದು|ಹೆಸರು|ಹಸು|ಆಶೀರ್)\s+([^\s,।.]+)\s+ಅಂತ",
        r"ನನ್ನ ಹೆಸರು \1.",
        s,
    )

    # 4. Rural H-dropping & code-mixed English clinical terms in Kannada script
    s = re.sub(r"ಒಟ್ಟಿನೋ(?:\s*ಇದೆ)?|ಒಟ್ಟೆ\s*ನೋವು", "ಹೊಟ್ಟೆ ನೋವು ಇದೆ.", s)
    s = re.sub(r"ತಲಿ\s*ನೋವು|ತಿನ್ನೋ\s*ಇದೆ|ತಿನ್ನೆನೋ\s*ಇದೆ", "ತಲೆ ನೋವು ಇದೆ.", s)
    s = re.sub(r"ಯೆದೆ\s*ನೋವು", "ಎದೆ ನೋವು", s)
    s = re.sub(r"ಕ್ಯಾಬ್ಲೆಟ್|ಕ್ಯಾಬ್ಲೇಟ್|ಟ್ಯಾಬ್ಲೆಟ್", "ಮಾತ್ರೆ", s)
    s = re.sub(
        r"(?:ವಾಮಿಟಿಂಗ್|ವಾಮೀಟಿಂಗ್)\s*(?:ಆಗ್ತಾರ|ಆಗ್ತಾವೆ|ಆಗ್ತಿದೆ|ಇದೆ)?",
        "ವಾಂತಿ ಆಗುತ್ತಿದೆ.",
        s,
    )
    s = re.sub(r"ಲೂಸ್\s*ಮೋಷನ್", "ಭೇದಿ", s)
    s = re.sub(r"ಫೀವರ್|ಜೊರ", "ಜ್ವರ", s)
    s = re.sub(r"ಗ್ಯಾಸ್ಟ್ರಿಕ್|ಅಸಿಡಿಟಿ", "ಹೊಟ್ಟೆ ಉರಿ", s)
    s = re.sub(r"ಬ್ರೀತಿಂಗ್\s*ಪ್ರಾಬ್ಲಮ್", "ಉಸಿರಾಟದ ತೊಂದರೆ", s)

    # 5. Spoken "ಮತ್ತೆ" ("and") between anatomical terms & truncated "ಕಾಲ್"/"ಕಾಲ" ("leg")
    s = re.sub(rf"({ANATOMY})\s+(?:ಮತ್ತು|ಮತ್ತೆ)\s+(?:ಕಾಲ್|ಕಾಲ)(?=\s|$)", r"\1 ಮತ್ತು ಕಾಲು", s)
    s = re.sub(rf"({ANATOMY})\s+ಮತ್ತೆ\s+({ANATOMY})", r"\1 ಮತ್ತು \2", s)
    s = re.sub(
        r"(?:^|\s)(?:ಕಾಲ್|ಕಾಲ)(?=\s+(?:ಕೂಡ|ಮತ್ತು|ನೋವು|ನೋಡ್ತಾ|ನೋಡತಾ|ನೋವ್ತಾ|ನೋಯ್ತಾ|ನೋಯುತ್ತಿದೆ|ಚುಚ್ಚು|ಚೂದಿ|ಸೂದಿ|ಊತ|ಜೋಮು|ಉರಿ))",
        " ಕಾಲು",
        s,
    )
    s = re.sub(r"ಕಾಲು\s+ಕಾಲು", "ಕಾಲು", s)

    # 6. Misheard colloquial continuous pain/symptom verbs ("ನೋಡ್ತಾ ಇದೆ" / "ಚೂದಿ ಅದ್ನುತಾ ಇದೆ" / "ನೋವ್ತಾ ಇದೆ")
    s = re.sub(
        r"(?:ಚೂದಿ|ಸೂದಿ)\s*(?:ಅದ್ನುತಾ|ಅದು\s*ನೋಡ್ತಾ|ಅದ್\s*ನೋಡ್ತಾ|ಅದು\s*ನೋವ್ತಾ|ಅದ್\s*ನೋವ್ತಾ|ನೋವ್ತಾ|ನೋಡ್ತಾ)\s*(?:ಇದೆ|ಇದ್ದಾರೆ|ಇಲ್ಲಿ)",
        "ಸೂಜಿ ಚುಚ್ಚಿದಂತೆ ನೋವು ಇದೆ.",
        s,
    )
    s = re.sub(
        rf"({ANATOMY}(?:\s+ಮತ್ತು\s+{ANATOMY})?(?:\s+ಕೂಡ)?)\s+(?:ನೋಡ್ತಾ|ನೋಡತಾ|ನೋವ್ತಾ|ನೋಯ್ತಾ|ನೋಯುತ್ತಾ|ಅದ್ನುತಾ)\s*(?:ಇದೆ|ಇದ್ದಾರೆ|ಇಲ್ಲಿ|ಇದಾವೆ)",
        r"\1 ನೋವು ಇದೆ.",
        s,
    )
    s = re.sub(r"ಉರಿತಾ\s*ಇದೆ|ಉರಿಯುತ್ತಾ\s*ಇದೆ", "ಉರಿ ಇದೆ.", s)
    s = re.sub(r"ಊದಿಕೊಂಡಿದೆ|ಊದ್ಕೊಂಡಿದೆ", "ಊತ ಇದೆ.", s)
    s = re.sub(r"ತಲೆ\s*ಸುತ್ತುತ್ತಾ\s*ಇದೆ|ತಲೆ\s*ಸುತ್ತುತ್ತಿದೆ", "ತಲೆ ಸುತ್ತು ಇದೆ.", s)

    display_kn = re.sub(r"\s+", " ", s).strip()
    display_kn = re.sub(r"\.\.+", ".", display_kn)

    # 7. Formalize colloquial verb contractions & insert clause boundaries for NLLB clinical accuracy
    mt_kn = display_kn
    mt_kn = re.sub(r"(?:ಸಕ್ಕರೆ|ಶುಗರ್)\s+ಮಾತ್ರೆ", "ಮಧುಮೇಹದ ಮಾತ್ರೆ", mt_kn)
    mt_kn = re.sub(r"ಬಿಪಿ\s+ಮಾತ್ರೆ", "ರಕ್ತದೊತ್ತಡದ ಮಾತ್ರೆ", mt_kn)
    mt_kn = re.sub(r"ತಗೊಳ್ತಿದ್ದೀನಿ|ತಗೋತಿದ್ದೀನಿ|ತಗೊಳ್ತೀನಿ|ತಗೋತೀನಿ", "ತೆಗೆದುಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ.", mt_kn)
    mt_kn = re.sub(r"ಜಾಸ್ತಿ\s+ಆಗುತ್ತೆ|ಹೆಚ್ಚಾಗುತ್ತೆ", "ಹೆಚ್ಚಾಗುತ್ತದೆ.", mt_kn)
    mt_kn = re.sub(r"ಕಡಿಮೆ\s+ಆಗಿಲ್ಲ", "ಕಡಿಮೆಯಾಗಿಲ್ಲ.", mt_kn)
    mt_kn = re.sub(r"ತಿಂದ\s+ಮೇಲೆ", "ಊಟ ಮಾಡಿದ ನಂತರ", mt_kn)
    mt_kn = re.sub(r"\b(ಇದೆ|ಆಯಿತು|ಆಗಿಲ್ಲ|ಇಲ್ಲ|ಆಗುತ್ತದೆ|ಆಗುತ್ತಿದೆ)(?=\s+[^\s.])", r"\1.", mt_kn)
    mt_kn = re.sub(r"\.\.+", ".", mt_kn)

    return display_kn, mt_kn


def is_wav_silent(wav_path: str, rms_threshold: float = 45.0) -> bool:
    try:
        with wave.open(wav_path, "rb") as wf:
            frames = wf.readframes(wf.getnframes())
            if not frames:
                return True
            samples = array.array("h", frames)
            if len(samples) == 0:
                return True
            sum_sq = sum(float(s) * float(s) for s in samples)
            rms = math.sqrt(sum_sq / len(samples))
            return rms < rms_threshold
    except Exception:
        return False


def translate_text(text: str, source: str = "kn", target: str = "en") -> str:
    cleaned = text.strip()
    if not cleaned:
        return ""
    _, translator, tokenizer = get_engines()

    if source == "kn" and target == "en":
        _, mt_kn = normalize_spoken_clinical_kn(cleaned)
        clauses = [c.strip() for c in re.split(r"[.।!?]+", mt_kn) if c.strip()]
        tokenizer.src_lang = "kan_Knda"
        parts: list[str] = []
        for cl in clauses:
            tokens = tokenizer.convert_ids_to_tokens(tokenizer.encode(cl))
            res = translator.translate_batch(
                [tokens],
                target_prefix=[["eng_Latn"]],
                beam_size=3,
                max_decoding_length=128,
                no_repeat_ngram_size=3,
            )
            hyp = res[0].hypotheses[0][1:]
            en_cl = tokenizer.decode(tokenizer.convert_tokens_to_ids(hyp), skip_special_tokens=True).strip()
            en_cl = en_cl.strip('"').strip()
            if en_cl:
                parts.append(en_cl.rstrip(".") + ".")
        return " ".join(parts)

    src_code = "kan_Knda" if source == "kn" else "eng_Latn"
    tgt_code = "eng_Latn" if target == "en" else "kan_Knda"
    tokenizer.src_lang = src_code
    tokens = tokenizer.convert_ids_to_tokens(tokenizer.encode(cleaned))
    res = translator.translate_batch(
        [tokens],
        target_prefix=[[tgt_code]],
        beam_size=3,
        max_decoding_length=128,
        no_repeat_ngram_size=3,
    )
    hyp = res[0].hypotheses[0][1:]
    decoded = tokenizer.decode(tokenizer.convert_tokens_to_ids(hyp), skip_special_tokens=True).strip()
    return decoded.strip('"').strip()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Never block startup: the container must accept /health right away.
    start_warmup()
    yield


app = FastAPI(title="SwasthVaani Kannada ASR + Clinical MT", lifespan=lifespan)


@app.get("/")
def root():
    """Landing route so the service is identifiable when opened in a browser."""
    return {
        "service": "SwasthVaani Kannada ASR + Clinical MT",
        "ok": True,
        "docs": "/docs",
        "endpoints": {
            "GET /health": "liveness check plus the model names in use",
            "POST /transcribe": "raw audio body (webm/wav/ogg) -> {text, en, silent}",
            "POST /translate": "JSON {text, source, target} -> {text}",
        },
    }


@app.get("/favicon.ico")
def favicon():
    """Browsers always ask for this; answer 204 so the log stays clean."""
    return Response(status_code=204)


@app.get("/health")
def health():
    return {
        "ok": True,
        "ready": _ready.is_set(),
        "asr_model": ASR_HF_MODEL,
        "mt_model": NLLB_TOKENIZER_ID,
        "engine": "ctranslate2-int8-clinical",
    }


class TranslatePayload(BaseModel):
    text: str
    source: str = "kn"
    target: str = "en"


@app.post("/translate")
def translate_endpoint(payload: TranslatePayload):
    if payload.source not in ("kn", "en") or payload.target not in ("kn", "en"):
        raise HTTPException(status_code=400, detail="Unsupported language pair")
    out = translate_text(payload.text, payload.source, payload.target)
    return {"text": out}


@app.post("/transcribe")
async def transcribe(request: Request):
    audio_bytes = await request.body()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio body")

    if not _ready.is_set():
        # Keep retrying the warm-up if the first attempt failed.
        start_warmup()
        return JSONResponse(
            status_code=503,
            content={
                "warming": True,
                "text": "",
                "en": "",
                "silent": False,
                "detail": "Models are still loading on first run.",
            },
        )

    with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as raw_f:
        raw_f.write(audio_bytes)
        raw_path = raw_f.name

    wav_path = raw_path + ".wav"
    try:
        subprocess.run(
            ["ffmpeg", "-y", "-i", raw_path, "-ar", "16000", "-ac", "1", wav_path],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        if is_wav_silent(wav_path):
            return {"text": "", "en": "", "silent": True}

        asr_model, _, _ = get_engines()
        t_asr = time.perf_counter()
        segments, _ = asr_model.transcribe(
            wav_path,
            language="kn",
            beam_size=2,
            best_of=2,
            condition_on_previous_text=False,
            without_timestamps=True,
            vad_filter=True,
        )
        raw_kn = " ".join(s.text.strip() for s in segments if s.text.strip()).strip()
        asr_s = time.perf_counter() - t_asr
        if not raw_kn or re.fullmatch(r"[-_.\s]+", raw_kn):
            print(f"[ASR] asr={asr_s:.2f}s text=empty", flush=True)
            return {"text": "", "en": "", "silent": True}

        t_mt = time.perf_counter()
        display_kn, _ = normalize_spoken_clinical_kn(raw_kn)
        en_text = translate_text(display_kn, source="kn", target="en")
        mt_s = time.perf_counter() - t_mt
        print(
            f"[ASR] asr={asr_s:.2f}s mt={mt_s:.2f}s kn_chars={len(display_kn)}",
            flush=True,
        )
        return {"text": display_kn, "en": en_text, "silent": False}
    finally:
        for p in (raw_path, wav_path):
            if os.path.exists(p):
                os.remove(p)
