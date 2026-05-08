.PHONY: up down logs migrate seed reset

up:
	docker compose up -d

down:
	docker compose down

logs:
	docker compose logs -f

migrate:
	docker compose exec backend alembic upgrade head

seed:
	docker compose exec backend python -m app.scripts.seed

reset:
	docker compose down -v
	docker compose up -d
