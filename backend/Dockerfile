FROM python:3.11-slim

# ── Build argument: development | production ────────────────
ARG APP_ENV=development
ENV APP_ENV=${APP_ENV}

# ── System dependencies ─────────────────────────────────────
# curl: needed for Docker HEALTHCHECK
# libpq-dev / gcc: needed for psycopg2 compilation fallback
# openjdk-17-jre-headless: needed for PySpark / JVM
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    gcc \
    libpq-dev \
    default-jre-headless \
  && rm -rf /var/lib/apt/lists/*

# ── Non-root user ───────────────────────────────────────────
RUN groupadd --gid 1001 appgroup && \
    useradd  --uid 1001 --gid appgroup --shell /bin/bash --create-home appuser

# ── Working directory ───────────────────────────────────────
WORKDIR /app

# ── Python dependencies ─────────────────────────────────────
# Copy requirements first to leverage Docker layer caching
COPY --chown=appuser:appgroup requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# ── Application code ────────────────────────────────────────
COPY --chown=appuser:appgroup . .

# Create logs directory
RUN mkdir -p /app/logs && chown appuser:appgroup /app/logs

# ── Switch to non-root user ─────────────────────────────────
USER appuser

# ── Port ────────────────────────────────────────────────────
EXPOSE 8000

# ── Health check ────────────────────────────────────────────
# Hits /health endpoint every 30s; retries 3 times before marking unhealthy
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

# ── Startup command ─────────────────────────────────────────
# Development: --reload for hot reloading (code is volume-mounted)
# Production:  stable workers, no reload
CMD if [ "$APP_ENV" = "production" ]; then \
        uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2; \
    else \
        uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload; \
    fi
