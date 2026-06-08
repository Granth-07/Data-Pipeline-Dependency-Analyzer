.PHONY: up down build logs ps restart \
        migrate seed reset \
        shell-backend shell-db shell-frontend \
        lint-backend test-backend \
        help

# ── Docker Compose ───────────────────────────────────────────

## Start all services in detached mode
up:
	docker compose up -d

## Build (or rebuild) all images
build:
	docker compose build

## Build and start all services
up-build:
	docker compose up -d --build

## Stop all services
down:
	docker compose down

## Stop and remove volumes (full reset)
reset:
	docker compose down -v
	docker compose up -d --build

## Restart all services
restart:
	docker compose restart

## Follow logs for all services (Ctrl+C to exit)
logs:
	docker compose logs -f

## Follow logs for a single service: make logs-backend
logs-%:
	docker compose logs -f $*

## Show running container status
ps:
	docker compose ps

# ── Database ─────────────────────────────────────────────────

## Run Alembic migrations
migrate:
	docker compose exec backend alembic upgrade head

## Seed demo pipelines and failure events into PostgreSQL
seed:
	docker compose exec backend python scripts/seed.py

## Open a psql shell inside the db container
shell-db:
	docker compose exec db psql -U $${POSTGRES_USER:-postgres} -d $${POSTGRES_DB:-pipeline_analyzer}

# ── Shells ───────────────────────────────────────────────────

## Open a bash shell in the backend container
shell-backend:
	docker compose exec backend bash

## Open a sh shell in the frontend container
shell-frontend:
	docker compose exec frontend sh

# ── Quality ──────────────────────────────────────────────────

## Lint backend with ruff
lint-backend:
	docker compose exec backend ruff check app/

## Run backend tests with pytest
test-backend:
	docker compose exec backend pytest -v

# ── Help ─────────────────────────────────────────────────────

## Show this help message
help:
	@echo ""
	@echo "Data Pipeline Dependency Analyzer — Makefile Commands"
	@echo "──────────────────────────────────────────────────────"
	@grep -E '^## ' $(MAKEFILE_LIST) | sed 's/## /  /'
	@echo ""
