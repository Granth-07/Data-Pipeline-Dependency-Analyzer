#!/usr/bin/env bash
# wait_for_db.sh — Wait until PostgreSQL is ready before starting the backend.
# Used as an optional entrypoint wrapper in Docker or CI environments.
#
# Usage:
#   ./scripts/wait_for_db.sh
#   ./scripts/wait_for_db.sh uvicorn app.main:app --host 0.0.0.0 --port 8000

set -e

DB_HOST="${DB_HOST:-db}"
DB_PORT="${DB_PORT:-5432}"
DB_USER="${POSTGRES_USER:-postgres}"
MAX_RETRIES="${DB_WAIT_RETRIES:-30}"
WAIT_SECONDS="${DB_WAIT_INTERVAL:-2}"

echo "⏳ Waiting for PostgreSQL at ${DB_HOST}:${DB_PORT}..."

attempt=0
until pg_isready -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" > /dev/null 2>&1; do
    attempt=$((attempt + 1))
    if [ "$attempt" -ge "$MAX_RETRIES" ]; then
        echo "❌ PostgreSQL did not become ready after $((MAX_RETRIES * WAIT_SECONDS))s. Exiting."
        exit 1
    fi
    echo "   Attempt $attempt/$MAX_RETRIES — retrying in ${WAIT_SECONDS}s..."
    sleep "$WAIT_SECONDS"
done

echo "✅ PostgreSQL is ready."

# If extra arguments were passed, execute them (e.g. the uvicorn command)
if [ "$#" -gt 0 ]; then
    exec "$@"
fi
