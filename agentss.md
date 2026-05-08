# Data Pipeline Dependency Analyzer — Antigravity Agent Build Spec

> **Project:** Data Pipeline Dependency Analyzer  
> **Course:** Big Data Analytics (BDA)  
> **Submitted by:** Granth Rajpurohit  
> **Agent System:** Antigravity  
> **Document Purpose:** Complete build specification for parallel multi-agent execution

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [What the Project Does](#what-the-project-does)
3. [System Architecture](#system-architecture)
4. [Tech Stack](#tech-stack)
5. [Agent Responsibilities](#agent-responsibilities)
   - [Frontend Agent](#frontend-agent)
   - [Backend Agent](#backend-agent)
   - [DevOps Agent](#devops-agent)
6. [Shared Contracts (API + Schema)](#shared-contracts)
7. [Folder Structure](#folder-structure)
8. [Build Order & Parallelism Rules](#build-order--parallelism-rules)
9. [Acceptance Criteria](#acceptance-criteria)

---

## Project Overview

The **Data Pipeline Dependency Analyzer** is a full-stack Big Data observability tool. It allows data engineers to upload a pipeline configuration (JSON/YAML), visualize the pipeline as an interactive Directed Acyclic Graph (DAG), simulate dataset failures, and instantly compute:

- **Upstream Root Cause** — which source dataset triggered the failure
- **Downstream Blast Radius** — every dependent dataset now broken

The Big Data layer (Apache Spark) processes historical pipeline execution logs to generate per-node failure statistics.

---

## What the Project Does

### Core User Flow

```
User uploads pipeline config (JSON/YAML)
        ↓
Backend parses it → builds a NetworkX DiGraph
        ↓
Frontend renders interactive DAG visualization
        ↓
User clicks a node → marks it as "failed"
        ↓
Backend runs BFS (downstream) + DFS on reversed graph (upstream)
        ↓
Frontend highlights:
  🔴 Red  = upstream root causes
  🟠 Orange = downstream affected datasets
  🟢 Green  = healthy, unaffected datasets
        ↓
Impact Report generated (node count, type summary, SLA risk)
        ↓
(Optional) Spark analyzes historical logs → failure frequency per node
```

### Two Core Graph Algorithms

| Algorithm | Direction | Purpose |
|-----------|-----------|---------|
| BFS (Breadth-First Search) | Forward (A → B → C) | Find all downstream affected datasets (blast radius) |
| DFS on Reversed Graph | Backward (C → B → A) | Trace upstream to find the original root cause |
| Topological Sort | Full graph | Validate DAG has no cycles; compute execution order |

---

## System Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     FRONTEND (React)                    │
│  Upload UI │ DAG Visualizer (D3.js) │ Impact Report UI  │
└────────────────────────┬────────────────────────────────┘
                         │ HTTP REST (JSON)
┌────────────────────────▼────────────────────────────────┐
│                   BACKEND (FastAPI)                     │
│  Graph Engine (NetworkX) │ Analysis API │ Metadata CRUD │
└──────────┬─────────────────────────────┬────────────────┘
           │                             │
┌──────────▼──────────┐   ┌─────────────▼────────────────┐
│  PostgreSQL          │   │  Apache Spark                │
│  (node metadata,     │   │  (process execution logs,    │
│   failure history)   │   │   compute failure stats)     │
└─────────────────────┘   └──────────────────────────────┘
```

All services are containerized via Docker Compose.

---

## Tech Stack

### Frontend
| Tool | Version | Purpose |
|------|---------|---------|
| React | 18.x | UI framework |
| TypeScript | 5.x | Type safety |
| D3.js | 7.x | DAG graph rendering + force simulation |
| dagre-d3 | latest | Hierarchical DAG layout |
| Tailwind CSS | 3.x | Styling |
| Axios | 1.x | HTTP client |
| React Query | 5.x | API state management |
| Vite | 5.x | Build tool / dev server |

### Backend
| Tool | Version | Purpose |
|------|---------|---------|
| Python | 3.11+ | Core language |
| FastAPI | 0.110+ | REST API framework |
| NetworkX | 3.x | Graph construction + BFS/DFS/Topo |
| Pydantic | 2.x | Request/response validation |
| SQLAlchemy | 2.x | ORM for PostgreSQL |
| Alembic | latest | DB migrations |
| PyYAML | 6.x | Parse YAML pipeline configs |
| Uvicorn | latest | ASGI server |

### Big Data Layer
| Tool | Version | Purpose |
|------|---------|---------|
| Apache Spark | 3.5.x | Process pipeline execution logs |
| PySpark | 3.5.x | Python Spark API |
| Pandas | 2.x | Local data manipulation |
| Parquet (format) | — | Storage format for log files |

### Infrastructure / DevOps
| Tool | Version | Purpose |
|------|---------|---------|
| Docker | 24.x | Containerization |
| Docker Compose | 2.x | Multi-service orchestration |
| PostgreSQL | 16.x | Metadata + failure history store |
| Nginx | 1.25 | Reverse proxy (frontend → backend routing) |
| GitHub Actions | — | CI pipeline (lint + test) |

---

## Agent Responsibilities

> ⚠️ **CRITICAL RULE FOR ALL AGENTS:** Never modify files outside your designated folders. Read the Shared Contracts section before writing any code. All inter-agent communication happens through the API contract and shared type definitions ONLY.

---

### Frontend Agent

**Owns:** `/frontend/` directory — nothing outside it.

**Stack:** React 18 + TypeScript + D3.js + Tailwind CSS + Vite

#### Tasks

**1. Project Setup**
- Initialize Vite + React + TypeScript project in `/frontend/`
- Install: `d3`, `dagre-d3`, `axios`, `@tanstack/react-query`, `tailwindcss`
- Configure `tailwind.config.ts` and `postcss.config.js`
- Set `VITE_API_BASE_URL` in `.env` pointing to `http://localhost:8000`

**2. Upload Page** (`/frontend/src/pages/UploadPage.tsx`)
- Drag-and-drop file upload component accepting `.json` and `.yaml`/`.yml` files
- On upload, POST to `POST /api/pipeline/upload` (see Shared Contracts)
- Show loading spinner while waiting for graph response
- On success, navigate to `/visualizer?pipeline_id={id}`
- On error, show inline error message (not a toast)
- Also include a "Load Sample Pipeline" button that POSTs the sample payload (see Shared Contracts → Sample Payload)

**3. DAG Visualizer Page** (`/frontend/src/pages/VisualizerPage.tsx`)
- On mount, fetch `GET /api/pipeline/{pipeline_id}/graph`
- Render DAG using D3.js + dagre layout (left-to-right direction)
- Node appearance:
  - Default: neutral gray card with node name + type label
  - `status: "failed"` → red border + red glow animation
  - `status: "affected"` → orange border
  - `status: "root_cause"` → red fill + pulsing animation
  - `status: "healthy"` → green border
- Edges: curved SVG paths with arrow markers
- On node click → set as `selectedNode` in local state
- "Analyze Failure" button → POST to `/api/pipeline/{id}/analyze` with `{ failed_node: selectedNode }`
- On analysis response → update node statuses in D3 and re-render colors
- Reset button → clears all statuses back to default

**4. Impact Report Panel** (`/frontend/src/components/ImpactReport.tsx`)
- Shown as a slide-in right panel after analysis
- Displays:
  - Failed node name + type
  - Upstream root causes (list with node names + types)
  - Downstream affected nodes (list with node names + types)
  - Summary stats: total affected count, dashboard count, ML input count
  - Execution order (topological sort result)
- "Export JSON" button → triggers download of the analysis response JSON

**5. Spark Stats Page** (`/frontend/src/pages/StatsPage.tsx`)
- Upload a `.csv` or `.parquet` log file
- POST to `/api/spark/analyze-logs`
- Render a bar chart (D3.js) showing failure frequency per node
- Show a table with: node_id, failure_count, avg_cascade_depth, most_common_downstream

**6. API Layer** (`/frontend/src/api/client.ts`)
- Centralized Axios instance with base URL from `VITE_API_BASE_URL`
- All API calls go through typed functions in this file — no raw `fetch()` anywhere in components
- Export typed functions: `uploadPipeline()`, `getGraph()`, `analyzeFailure()`, `analyzeLogs()`

**7. TypeScript Types** (`/frontend/src/types/pipeline.ts`)
- Define all types based on Shared Contracts section below
- Import these types everywhere — no `any` types allowed

#### Frontend File Tree
```
frontend/
├── src/
│   ├── api/
│   │   └── client.ts
│   ├── components/
│   │   ├── DAGCanvas.tsx
│   │   ├── ImpactReport.tsx
│   │   ├── NodeCard.tsx
│   │   ├── UploadZone.tsx
│   │   └── StatsChart.tsx
│   ├── pages/
│   │   ├── UploadPage.tsx
│   │   ├── VisualizerPage.tsx
│   │   └── StatsPage.tsx
│   ├── types/
│   │   └── pipeline.ts
│   ├── App.tsx
│   └── main.tsx
├── public/
├── index.html
├── vite.config.ts
├── tailwind.config.ts
├── tsconfig.json
└── package.json
```

---

### Backend Agent

**Owns:** `/backend/` directory — nothing outside it.

**Stack:** Python 3.11 + FastAPI + NetworkX + PostgreSQL + PySpark

#### Tasks

**1. Project Setup**
- Create FastAPI app in `/backend/`
- `requirements.txt` must include: `fastapi`, `uvicorn`, `networkx`, `pydantic`, `sqlalchemy`, `alembic`, `psycopg2-binary`, `pyyaml`, `pyspark`, `pandas`, `python-multipart`
- Read DB URL from env var: `DATABASE_URL` (set in `.env`, injected by DevOps agent via docker-compose)

**2. Graph Engine** (`/backend/app/graph/engine.py`)
- `build_graph(nodes, edges) → nx.DiGraph`
- `validate_dag(G) → bool` (check acyclicity using `nx.is_directed_acyclic_graph`)
- `get_downstream(G, node_id) → List[str]` (BFS using `nx.bfs_tree`)
- `get_upstream(G, node_id) → List[str]` (DFS on `G.reverse()`)
- `get_topological_order(G) → List[str]` (using `nx.topological_sort`)
- Raise `ValueError` if graph has cycles

**3. Pipeline Config Parser** (`/backend/app/graph/parser.py`)
- `parse_json(file_content: str) → PipelineConfig`
- `parse_yaml(file_content: str) → PipelineConfig`
- Validate against Pydantic schema (see Shared Contracts)
- Raise `HTTPException(422)` on malformed input

**4. Database Models** (`/backend/app/models/`)
- `Pipeline` — id (UUID), name, created_at, raw_config (JSON)
- `PipelineNode` — id, pipeline_id (FK), node_id (str), node_type, owner, sla
- `FailureEvent` — id, pipeline_id (FK), failed_node, upstream (JSON array), downstream (JSON array), timestamp

**5. API Routes** — implement EXACTLY as defined in Shared Contracts:

  - `POST /api/pipeline/upload`
  - `GET  /api/pipeline/{pipeline_id}/graph`
  - `POST /api/pipeline/{pipeline_id}/analyze`
  - `GET  /api/pipeline/{pipeline_id}/history`
  - `POST /api/spark/analyze-logs`

**6. Spark Job** (`/backend/app/spark/log_analyzer.py`)
- `analyze_logs(file_path: str) → List[NodeStats]`
- Read CSV or Parquet log file using PySpark
- Expected log schema: `timestamp, pipeline_id, node_id, status (SUCCESS/FAILED), duration_ms`
- Compute per node:
  - `failure_count` — total FAILED rows for that node
  - `success_rate` — SUCCEEDED / total runs
  - `avg_cascade_depth` — average downstream count at time of failure (join with graph data)
- Return as list of `NodeStats` Pydantic objects

**7. CORS Configuration**
- Allow origin `http://localhost:5173` (Vite dev server)
- Allow all methods and headers

**8. Health Check**
- `GET /health` → `{ "status": "ok", "db": "connected" }`

#### Backend File Tree
```
backend/
├── app/
│   ├── api/
│   │   ├── pipeline.py      ← pipeline routes
│   │   └── spark.py         ← spark routes
│   ├── graph/
│   │   ├── engine.py        ← NetworkX graph algorithms
│   │   └── parser.py        ← JSON/YAML parser
│   ├── models/
│   │   ├── pipeline.py      ← SQLAlchemy models
│   │   └── schemas.py       ← Pydantic schemas
│   ├── spark/
│   │   └── log_analyzer.py  ← PySpark log analysis
│   ├── db/
│   │   └── session.py       ← DB session factory
│   └── main.py              ← FastAPI app entry point
├── alembic/
│   └── versions/
├── alembic.ini
├── requirements.txt
└── Dockerfile
```

---

### DevOps Agent

**Owns:** root-level config files only — `docker-compose.yml`, `nginx.conf`, `.env.example`, `Makefile`, `.github/`. Never touches `/frontend/` or `/backend/` source code.

**Stack:** Docker, Docker Compose, Nginx, GitHub Actions

#### Tasks

**1. `.env.example`** (root level)
```env
# Database
DATABASE_URL=postgresql://postgres:postgres@db:5432/pipeline_analyzer
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=pipeline_analyzer

# Backend
BACKEND_PORT=8000

# Frontend
VITE_API_BASE_URL=http://localhost:8000
```

**2. `docker-compose.yml`** (root level)

Services to define:

| Service | Build Context | Port | Depends On |
|---------|--------------|------|------------|
| `db` | postgres:16-alpine image | 5432 | — |
| `backend` | `./backend` | 8000 | db |
| `frontend` | `./frontend` | 5173 | backend |
| `nginx` | nginx:1.25-alpine image | 80 | frontend, backend |

- `db` service: use named volume `pg_data:/var/lib/postgresql/data`, pass `POSTGRES_*` env vars
- `backend` service: build from `./backend/Dockerfile`, inject `DATABASE_URL` from env, add healthcheck on `GET /health`
- `frontend` service: build from `./frontend/Dockerfile`, inject `VITE_API_BASE_URL`
- `nginx` service: mount `./nginx.conf`, proxy `/api/*` to `backend:8000`, proxy `/*` to `frontend:5173`

**3. `nginx.conf`** (root level)
```nginx
server {
    listen 80;

    location /api/ {
        proxy_pass http://backend:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    location / {
        proxy_pass http://frontend:5173;
        proxy_set_header Host $host;
    }
}
```

**4. `/backend/Dockerfile`**
```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

**5. `/frontend/Dockerfile`**
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json .
RUN npm install
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
```

**6. `Makefile`** (root level — convenience commands)
```makefile
up:
	docker compose up --build -d

down:
	docker compose down

logs:
	docker compose logs -f

migrate:
	docker compose exec backend alembic upgrade head

seed:
	docker compose exec backend python -m app.seed

reset:
	docker compose down -v && docker compose up --build -d
```

**7. `.github/workflows/ci.yml`**
```yaml
name: CI
on: [push, pull_request]
jobs:
  backend-lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: '3.11' }
      - run: pip install ruff && ruff check backend/

  frontend-lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: cd frontend && npm install && npm run lint
```

---

## Shared Contracts

> This section is the **single source of truth** for all API shapes. Frontend Agent reads this to build `client.ts` types. Backend Agent reads this to build FastAPI schemas. Neither agent deviates from these contracts.

### Pipeline Config Input Schema (what user uploads)

```json
{
  "name": "Sales Analytics Pipeline",
  "nodes": [
    { "id": "raw_sales",    "type": "source",     "owner": "data-eng", "sla": "06:00" },
    { "id": "clean_sales",  "type": "staging",    "owner": "data-eng", "sla": "07:00" },
    { "id": "sales_kpis",   "type": "aggregated", "owner": "analytics","sla": "08:00" },
    { "id": "revenue_dash", "type": "dashboard",  "owner": "bi-team",  "sla": "09:00" },
    { "id": "exec_report",  "type": "dashboard",  "owner": "bi-team",  "sla": "09:30" }
  ],
  "edges": [
    { "from": "raw_sales",   "to": "clean_sales"  },
    { "from": "clean_sales", "to": "sales_kpis"   },
    { "from": "sales_kpis",  "to": "revenue_dash" },
    { "from": "sales_kpis",  "to": "exec_report"  }
  ]
}
```

### API Endpoints

#### `POST /api/pipeline/upload`
- **Request:** `multipart/form-data` with field `file` (`.json` or `.yaml`)
- **Response 200:**
```json
{
  "pipeline_id": "uuid-string",
  "name": "Sales Analytics Pipeline",
  "node_count": 5,
  "edge_count": 4,
  "is_valid_dag": true
}
```
- **Response 422:** `{ "detail": "Cycle detected in pipeline graph" }`

---

#### `GET /api/pipeline/{pipeline_id}/graph`
- **Response 200:**
```json
{
  "pipeline_id": "uuid-string",
  "nodes": [
    {
      "id": "raw_sales",
      "label": "raw_sales",
      "type": "source",
      "owner": "data-eng",
      "sla": "06:00",
      "status": "idle"
    }
  ],
  "edges": [
    { "from": "raw_sales", "to": "clean_sales" }
  ],
  "topological_order": ["raw_sales", "clean_sales", "sales_kpis", "revenue_dash", "exec_report"]
}
```

---

#### `POST /api/pipeline/{pipeline_id}/analyze`
- **Request body:**
```json
{ "failed_node": "raw_sales" }
```
- **Response 200:**
```json
{
  "failed_node": "raw_sales",
  "upstream": [],
  "downstream": ["clean_sales", "sales_kpis", "revenue_dash", "exec_report"],
  "node_statuses": {
    "raw_sales":    "failed",
    "clean_sales":  "affected",
    "sales_kpis":   "affected",
    "revenue_dash": "affected",
    "exec_report":  "affected"
  },
  "summary": {
    "total_affected": 4,
    "source_count": 0,
    "staging_count": 1,
    "aggregated_count": 1,
    "dashboard_count": 2,
    "ml_count": 0
  },
  "is_root_source": true
}
```

---

#### `GET /api/pipeline/{pipeline_id}/history`
- **Response 200:**
```json
[
  {
    "event_id": "uuid",
    "failed_node": "raw_sales",
    "downstream_count": 4,
    "timestamp": "2026-05-07T21:00:00Z"
  }
]
```

---

#### `POST /api/spark/analyze-logs`
- **Request:** `multipart/form-data` with field `file` (`.csv` or `.parquet`)
- **Expected CSV columns:** `timestamp, pipeline_id, node_id, status, duration_ms`
- **Response 200:**
```json
{
  "stats": [
    {
      "node_id": "raw_sales",
      "failure_count": 12,
      "total_runs": 150,
      "success_rate": 0.92,
      "avg_duration_ms": 4200
    }
  ]
}
```

### TypeScript Types (Frontend Agent uses these exactly)

```typescript
// /frontend/src/types/pipeline.ts

export type NodeStatus = "idle" | "failed" | "affected" | "root_cause" | "healthy";
export type NodeType = "source" | "staging" | "aggregated" | "dashboard" | "ml_input";

export interface PipelineNode {
  id: string;
  label: string;
  type: NodeType;
  owner: string;
  sla: string;
  status: NodeStatus;
}

export interface PipelineEdge {
  from: string;
  to: string;
}

export interface PipelineGraph {
  pipeline_id: string;
  nodes: PipelineNode[];
  edges: PipelineEdge[];
  topological_order: string[];
}

export interface AnalysisResult {
  failed_node: string;
  upstream: string[];
  downstream: string[];
  node_statuses: Record<string, NodeStatus>;
  summary: {
    total_affected: number;
    source_count: number;
    staging_count: number;
    aggregated_count: number;
    dashboard_count: number;
    ml_count: number;
  };
  is_root_source: boolean;
}

export interface NodeStats {
  node_id: string;
  failure_count: number;
  total_runs: number;
  success_rate: number;
  avg_duration_ms: number;
}
```

### Pydantic Schemas (Backend Agent uses these exactly)

```python
# /backend/app/models/schemas.py

from pydantic import BaseModel
from typing import List, Dict, Optional
from enum import Enum

class NodeStatus(str, Enum):
    idle = "idle"
    failed = "failed"
    affected = "affected"
    root_cause = "root_cause"
    healthy = "healthy"

class NodeType(str, Enum):
    source = "source"
    staging = "staging"
    aggregated = "aggregated"
    dashboard = "dashboard"
    ml_input = "ml_input"

class NodeInput(BaseModel):
    id: str
    type: NodeType
    owner: str = "unknown"
    sla: Optional[str] = None

class EdgeInput(BaseModel):
    from_node: str = Field(..., alias="from")
    to_node: str = Field(..., alias="to")
    class Config: populate_by_name = True

class PipelineConfigInput(BaseModel):
    name: str
    nodes: List[NodeInput]
    edges: List[EdgeInput]

class AnalyzeRequest(BaseModel):
    failed_node: str

class AnalysisSummary(BaseModel):
    total_affected: int
    source_count: int
    staging_count: int
    aggregated_count: int
    dashboard_count: int
    ml_count: int

class AnalysisResponse(BaseModel):
    failed_node: str
    upstream: List[str]
    downstream: List[str]
    node_statuses: Dict[str, NodeStatus]
    summary: AnalysisSummary
    is_root_source: bool

class NodeStats(BaseModel):
    node_id: str
    failure_count: int
    total_runs: int
    success_rate: float
    avg_duration_ms: float
```

---

## Folder Structure

```
data-pipeline-analyzer/
├── frontend/                  ← Frontend Agent owns this
│   ├── src/
│   ├── public/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   └── Dockerfile             ← Written by DevOps Agent, never modified by Frontend
│
├── backend/                   ← Backend Agent owns this
│   ├── app/
│   │   ├── api/
│   │   ├── graph/
│   │   ├── models/
│   │   ├── spark/
│   │   ├── db/
│   │   └── main.py
│   ├── alembic/
│   ├── requirements.txt
│   ├── alembic.ini
│   └── Dockerfile             ← Written by DevOps Agent, never modified by Backend
│
├── docker-compose.yml         ← DevOps Agent owns this
├── nginx.conf                 ← DevOps Agent owns this
├── .env.example               ← DevOps Agent owns this
├── Makefile                   ← DevOps Agent owns this
├── .github/
│   └── workflows/
│       └── ci.yml             ← DevOps Agent owns this
├── sample_pipeline.json       ← Seed file (Backend Agent creates this)
├── sample_logs.csv            ← Seed file (Backend Agent creates this)
└── agents.md                  ← This file
```

---

## Build Order & Parallelism Rules

Agents work **in parallel by default**. The only hard dependency is the Shared Contracts section above — all agents must read it before writing any interface code.

```
Phase 0 (All agents simultaneously):
  ├── Frontend Agent:  scaffold Vite project, install deps, configure Tailwind
  ├── Backend Agent:   scaffold FastAPI app, install deps, write graph/engine.py
  └── DevOps Agent:    write docker-compose.yml, nginx.conf, .env.example, Makefile

Phase 1 (All agents simultaneously):
  ├── Frontend Agent:  build UploadPage + api/client.ts (mock API responses locally)
  ├── Backend Agent:   implement all 5 API routes with real graph logic
  └── DevOps Agent:    write both Dockerfiles, test docker compose up

Phase 2 (All agents simultaneously):
  ├── Frontend Agent:  build DAGCanvas.tsx + ImpactReport.tsx (connect to real API)
  ├── Backend Agent:   implement DB models + Alembic migrations + Spark job
  └── DevOps Agent:    write GitHub Actions CI workflow, test full stack

Phase 3 (Integration — agents coordinate via API contract):
  └── All agents verify their outputs match Shared Contracts exactly
      └── Run: make up → test full user flow end-to-end
```

### Non-Interference Rules

| Rule | Detail |
|------|--------|
| No cross-folder writes | Frontend Agent never writes to `/backend/`. Backend Agent never writes to `/frontend/`. DevOps Agent never modifies source code. |
| API contract is frozen | Once Phase 0 is complete, Shared Contracts cannot change without notifying all agents |
| Dockerfiles are DevOps-owned | Frontend and Backend agents must not modify their own Dockerfiles |
| Environment variables | Only DevOps agent defines env vars in `docker-compose.yml`. Backend reads from `os.environ`. Frontend reads from `import.meta.env`. |
| No hardcoded ports | Frontend uses `VITE_API_BASE_URL`. Backend uses `DATABASE_URL`. Never hardcode `localhost:8000` in source code. |

---

## Acceptance Criteria

The project is complete when ALL of the following pass:

- [ ] `make up` starts all services without errors
- [ ] `http://localhost` loads the Upload page
- [ ] Uploading `sample_pipeline.json` renders a correct DAG with all nodes and edges
- [ ] Clicking node `raw_sales` and clicking "Analyze" highlights downstream nodes in orange
- [ ] The Impact Report panel shows the correct upstream/downstream counts
- [ ] Uploading `sample_logs.csv` renders the Spark stats bar chart
- [ ] `GET /health` returns `{ "status": "ok", "db": "connected" }`
- [ ] `nx.is_directed_acyclic_graph(G)` returns `True` for all valid uploads
- [ ] Uploading a config with a cycle returns HTTP 422 with a clear error message
- [ ] All TypeScript types match the Pydantic schemas exactly (no `any` in frontend)
- [ ] GitHub Actions CI passes on push

