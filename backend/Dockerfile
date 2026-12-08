# FraudGuard AI — API image. Build from the repository root:
#   docker build -f backend/Dockerfile -t fraudguard-api .
FROM python:3.15-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# libgomp is required by XGBoost and scikit-learn's OpenMP builds
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY backend/requirements.txt backend/requirements.txt
RUN pip install -r backend/requirements.txt

# Application code, the ML package and the committed model + synthetic sample data.
# The Kaggle CSV is never baked into the image; mount it at /app/data/raw if you have it.
COPY ml/ ml/
COPY backend/ backend/
COPY models/ models/
COPY data/samples/ data/samples/

RUN useradd --create-home --uid 10001 fraudguard \
    && mkdir -p /app/var /app/data/raw \
    && chown -R fraudguard:fraudguard /app/var

USER fraudguard

ENV ENVIRONMENT=production \
    DATABASE_URL=sqlite:////app/var/fraudguard.db \
    MODELS_DIR=/app/models \
    KAGGLE_DATA_PATH=/app/data/raw/creditcard.csv \
    SYNTHETIC_DATA_PATH=/app/data/samples/synthetic_transactions.csv \
    PORT=8000

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD python -c "import os,urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\",\"8000\")}/api/v1/health', timeout=4)" || exit 1

WORKDIR /app/backend
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
