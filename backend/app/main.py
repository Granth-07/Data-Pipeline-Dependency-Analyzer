import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.pipeline import router as pipeline_router
from app.api.spark import router as spark_router
from app.models.pipeline import Base
from app.db.session import engine, get_db
from app.middleware.error_handler import ErrorHandlerMiddleware

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("pipeline.app")

# Create all tables on startup (Alembic handles migrations in production)
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Data Pipeline Dependency Analyzer",
    description="Enterprise DAG-based pipeline failure analysis API",
    version="2.0.0",
)

# ── Middleware ─────────────────────────────────────────────────────────────
app.add_middleware(ErrorHandlerMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ────────────────────────────────────────────────────────────────
app.include_router(pipeline_router, prefix="/api")
app.include_router(spark_router, prefix="/api")


# ── Health ─────────────────────────────────────────────────────────────────
@app.get("/health")
def health_check():
    """Check service health and DB connectivity."""
    db_status = "disconnected"
    try:
        db = next(get_db())
        db.execute(__import__("sqlalchemy").text("SELECT 1"))
        db_status = "connected"
    except Exception as e:
        logger.warning("DB health check failed: %s", e)
    return {"status": "ok", "db": db_status}


# ── Readiness ──────────────────────────────────────────────────────────────
@app.get("/readiness")
def readiness_check():
    """Kubernetes-style readiness probe."""
    try:
        db = next(get_db())
        db.execute(__import__("sqlalchemy").text("SELECT 1"))
        return {"ready": True}
    except Exception:
        from fastapi import Response
        return Response(status_code=503, content='{"ready": false}')