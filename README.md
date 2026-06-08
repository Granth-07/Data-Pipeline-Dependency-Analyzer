# Data Pipeline Dependency Analyzer

A full-stack tool for visualizing, analyzing, and debugging dependencies in data pipelines. Upload a pipeline configuration, simulate node failures, and instantly see which upstream and downstream jobs are affected — powered by graph theory and PySpark log analytics.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                        Browser                          │
│                 http://localhost (port 80)               │
└───────────────────────┬─────────────────────────────────┘
                        │
              ┌─────────▼─────────┐
              │      Nginx        │  Port 80
              │  (reverse proxy)  │
              └────┬─────────┬────┘
                   │         │
        /api/*     │         │  /*
                   ▼         ▼
      ┌──────────────┐  ┌──────────────┐
      │   FastAPI    │  │  React/Vite  │
      │   Backend    │  │   Frontend   │
      │  Port 8000   │  │  Port 5173   │
      └──────┬───────┘  └──────────────┘
             │
      ┌──────▼───────┐
      │  PostgreSQL  │  Port 5432
      │   Database   │
      └──────────────┘
             │
      ┌──────▼───────┐
      │   Adminer    │  Port 8080 (DB inspection UI)
      └──────────────┘
```

**Tech Stack:**
- **Backend:** FastAPI + SQLAlchemy + Alembic + NetworkX + PySpark
- **Frontend:** React + TypeScript + Vite + TailwindCSS
- **Database:** PostgreSQL 16
- **Analytics:** PySpark 3.5 (embedded in backend container)
- **Proxy:** Nginx 1.25
- **Orchestration:** Docker Compose

---

## Prerequisites

| Tool | Minimum Version | Notes |
|---|---|---|
| Docker Desktop | 4.x | Includes Docker Compose v2 |
| Git | 2.x | |
| Make | Any | Optional but recommended |

> **Windows users:** Use PowerShell or WSL2. Ensure Docker Desktop is running.

---

## Quick Start (Docker — Recommended)

```bash
# 1. Clone the repository
git clone https://github.com/your-org/data-pipeline-dependency-analyzer.git
cd data-pipeline-dependency-analyzer

# 2. Set up environment variables
cp .env.example .env
# Edit .env if needed (defaults work for local dev)

# 3. Start all services
make up
# or: docker compose up -d

# 4. Wait ~30 seconds for PostgreSQL to initialize, then seed demo data
make seed
# or: docker compose exec backend python scripts/seed.py

# 5. Open the app
open http://localhost          # Main app (via Nginx)
open http://localhost:8080     # Adminer DB UI
open http://localhost:8000/docs # FastAPI Swagger docs
```

---

## Services & Ports

| Service | URL | Description |
|---|---|---|
| **App (Nginx)** | http://localhost | Main entry point — routes to frontend/backend |
| **Frontend** | http://localhost:5173 | React dev server (direct access) |
| **Backend API** | http://localhost:8000 | FastAPI (direct access) |
| **API Docs** | http://localhost:8000/docs | Swagger UI |
| **Adminer** | http://localhost:8080 | Database inspection UI |
| **PostgreSQL** | localhost:5432 | Database (use Adminer or psql) |

**Adminer Login:**
- Server: `db`
- Username: `postgres`
- Password: `postgres`
- Database: `pipeline_analyzer`

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `APP_ENV` | `development` | `development` or `production` |
| `DEBUG` | `true` | Enable verbose logging |
| `DATABASE_URL` | `postgresql://postgres:postgres@db:5432/pipeline_analyzer` | SQLAlchemy connection string |
| `POSTGRES_USER` | `postgres` | PostgreSQL username |
| `POSTGRES_PASSWORD` | `postgres` | PostgreSQL password |
| `POSTGRES_DB` | `pipeline_analyzer` | Database name |
| `POSTGRES_PORT` | `5432` | PostgreSQL host port |
| `BACKEND_PORT` | `8000` | Backend host port |
| `FRONTEND_PORT` | `5173` | Frontend host port |
| `NGINX_PORT` | `80` | Nginx host port |
| `ADMINER_PORT` | `8080` | Adminer host port |
| `CORS_ORIGINS` | `http://localhost,...` | Comma-separated allowed origins |
| `VITE_API_BASE_URL` | `http://localhost/api` | API base URL baked into frontend |
| `LOG_FILE_PATH` | `/app/logs/analytics.log` | Path for PySpark analytics logs |
| `ENABLE_ADVANCED_GRAPH` | `false` | Feature flag for advanced graph mode |

---

## API Endpoint Summary

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Basic liveness check |
| `POST` | `/api/pipeline/upload` | Upload a JSON or YAML pipeline file |
| `GET` | `/api/pipeline/{id}/graph` | Get graph nodes, edges, topological order |
| `POST` | `/api/pipeline/{id}/analyze` | Simulate a node failure and get impact analysis |
| `GET` | `/api/pipeline/{id}/history` | List all failure events for a pipeline |
| `POST` | `/api/spark/analyze-logs` | Upload a CSV log file for PySpark analysis |

---

## Makefile Commands

```bash
make up           # Start all services (detached)
make up-build     # Build images and start
make down         # Stop all services
make reset        # Full reset: destroy volumes and restart
make logs         # Follow all service logs
make logs-backend # Follow backend logs only
make ps           # Show container status

make migrate      # Run Alembic migrations
make seed         # Seed demo pipelines into PostgreSQL

make shell-backend  # Open bash in backend container
make shell-db       # Open psql in db container
make shell-frontend # Open sh in frontend container

make lint-backend   # Run ruff linter on backend code
make test-backend   # Run pytest

make help           # Show all commands
```

---

## Loading Seeded Demo Data

The seed script loads two pre-built pipelines with sample failure events:

1. **Sales & ML Analytics Pipeline** — 10 nodes, 10 edges
2. **E-Commerce Data Lakehouse Pipeline** — 18 nodes, 20 edges

```bash
# Seed the data (Docker must be running)
make seed

# Verify in Adminer: http://localhost:8080
# Or via psql:
make shell-db
# Then:
SELECT name FROM pipelines;
```

After seeding, the pipelines are immediately available in the UI.

---

## Database Migrations

Alembic is configured to manage schema changes.

```bash
# Apply all pending migrations
make migrate
# or: docker compose exec backend alembic upgrade head

# Check current migration revision
docker compose exec backend alembic current

# Generate a new migration after model changes
docker compose exec backend alembic revision --autogenerate -m "describe your change"
```

> **Note:** For local development, `Base.metadata.create_all()` is called at startup as a fallback. Migrations are the recommended approach for any schema changes.

---

## Running Frontend and Backend Independently (Without Docker)

### Backend (local)

```bash
cd backend

# Create a virtual environment
python -m venv venv
source venv/bin/activate       # Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Set environment variables (or use a local .env)
export DATABASE_URL="sqlite:///./pipeline.db"   # SQLite fallback for local-only
export DEBUG=true

# Start the server
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### Frontend (local)

```bash
cd frontend

# Install dependencies
npm install

# Set the API URL (create a local .env)
echo "VITE_API_BASE_URL=http://localhost:8000/api" > .env

# Start the dev server
npm run dev
```

---

## Troubleshooting

### "Port already in use"
```bash
# Check what's using the port
netstat -ano | findstr :8000     # Windows
lsof -i :8000                    # macOS/Linux

# Change ports in .env without modifying docker-compose.yml
BACKEND_PORT=8001
```

### "Backend is unhealthy / not starting"
```bash
# Check backend logs
make logs-backend

# Common causes:
# 1. PostgreSQL not ready yet — wait 30s and retry
# 2. DATABASE_URL is wrong — verify .env
# 3. PySpark/Java issue — check JRE is installed in container
docker compose exec backend java -version
```

### "Database connection refused"
```bash
# Check if db container is healthy
make ps

# If db shows 'unhealthy', check its logs
make logs-db

# Manually check pg_isready
docker compose exec db pg_isready -U postgres
```

### "Adminer shows no tables"
```bash
# Run migrations first
make migrate
# Then seed
make seed
```

### "Frontend shows blank page or API errors"
- Ensure `VITE_API_BASE_URL` in `.env` is set correctly
- For Docker: use `http://localhost/api` (routed through Nginx)
- For local dev (no Docker): use `http://localhost:8000/api`
- Check the browser console for CORS errors

### "PySpark fails with Java error"
- PySpark requires Java. The backend Dockerfile installs `default-jre-headless`.
- If running locally (without Docker), install Java 17: https://adoptium.net/
- Set `JAVA_HOME` if not auto-detected.

### Full reset (wipe everything and start fresh)
```bash
make reset
# Wait for services to start, then:
make seed
```

---

## Project Structure

```
data-pipeline-dependency-analyzer/
├── docker-compose.yml          # All services
├── nginx.conf                  # Reverse proxy config
├── .env.example                # Environment variable template
├── Makefile                    # Developer shortcuts
├── sample_pipeline.json        # Example pipeline for manual upload
├── sample_logs.csv             # Example log file for PySpark analysis
│
├── backend/
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── alembic.ini
│   ├── requirements.txt
│   ├── migrations/
│   │   ├── env.py
│   │   └── versions/
│   │       └── 0001_initial_schema.py
│   ├── scripts/
│   │   ├── seed.py
│   │   └── wait_for_db.sh
│   └── app/
│       ├── main.py
│       ├── api/routes.py
│       ├── db/session.py
│       ├── models/pipeline.py
│       ├── schemas/pipeline.py
│       ├── graph/
│       └── spark/
│
├── frontend/
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── src/
│   └── ...
│
└── .github/
    └── workflows/
        ├── backend-ci.yml
        ├── frontend-ci.yml
        └── docker-build.yml
```
