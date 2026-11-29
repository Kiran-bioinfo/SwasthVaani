FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir torch==2.5.1 --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir -r requirements.txt \
 && pip install --no-cache-dir faster-whisper==1.1.0 sentencepiece==0.2.0

COPY server.py .

# Models are NOT baked by default: downloading + converting them during the
# build added several minutes to `docker compose up --build`, which is too slow
# for a first-time reviewer. Instead the container warms the models in a
# background thread at startup (see lifespan in server.py) while the app is
# already usable, and caches them in the hf-cache volume for every later run.
#
# For a stage demo where you want the very first recording to be instant, build
# with the models baked in:
#   docker compose build --build-arg BAKE_MODELS=1 asr
ARG BAKE_MODELS=0
RUN if [ "$BAKE_MODELS" = "1" ]; then \
      python -c "import time; t = time.perf_counter(); from server import get_engines; get_engines(); print('[bake] models ready in %.1fs' % (time.perf_counter() - t), flush=True)" \
      || echo "[bake] FAILED - the service will warm up at runtime instead"; \
    else \
      echo "[bake] skipped (BAKE_MODELS=0) - models warm in the background at startup"; \
    fi

EXPOSE 8000
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8000"]
