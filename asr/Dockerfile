FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir torch==2.5.1 torchaudio==2.5.1 --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir -r requirements.txt
RUN pip install --no-cache-dir faster-whisper==1.1.0 sentencepiece==0.2.0

COPY server.py .

# Bake both models into the image:
#   1. whisper-small-vaani-kannada -> CTranslate2 int8 (the slow conversion)
#   2. NLLB-200 distilled 600M int8 weights + tokenizer
# With these present, the first /transcribe call is fast and the whole demo
# runs with no network access.
#
# Note: this layer depends on server.py, so editing server.py re-runs the bake.
# To build without baking (e.g. offline), pass --build-arg BAKE_MODELS=0 and the
# service falls back to downloading on first request.
ARG BAKE_MODELS=1
RUN if [ "$BAKE_MODELS" = "1" ]; then \
      python -c "import time; t = time.perf_counter(); from server import get_engines; get_engines(); print('[bake] models ready in %.1fs' % (time.perf_counter() - t), flush=True)" \
      || echo "[bake] FAILED - the service will download models on first request instead"; \
    else \
      echo "[bake] skipped (BAKE_MODELS=0)"; \
    fi

EXPOSE 8000
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8000"]
