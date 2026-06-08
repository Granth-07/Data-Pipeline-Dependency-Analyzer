#!/usr/bin/env python3
"""
seed.py — Demo data seeder for Data Pipeline Dependency Analyzer.

Seeds two realistic pipelines and sample failure events into PostgreSQL.
Idempotent: safe to run multiple times without duplicating data.

Usage (inside Docker):
    docker compose exec backend python scripts/seed.py

Usage (local, with DATABASE_URL set):
    python scripts/seed.py
"""

import os
import sys
import uuid
import logging
from datetime import datetime, timedelta

# Ensure the app package is importable when run from /app
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import text
from app.db.session import engine, SessionLocal
from app.models.pipeline import Base, Pipeline, PipelineNode, PipelineEdge, FailureEvent

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
log = logging.getLogger(__name__)

# ─────────────────────────────────────────────────────────────────────────────
# Demo pipeline definitions
# ─────────────────────────────────────────────────────────────────────────────

PIPELINE_1 = {
    "id": "seed-pipeline-001",
    "name": "Sales & ML Analytics Pipeline",
    "nodes": [
        {"id": "raw_sales",     "name": "Raw Sales Data",          "type": "source"},
        {"id": "raw_events",    "name": "Raw Events Stream",        "type": "source"},
        {"id": "raw_crm",       "name": "Raw CRM Data",            "type": "source"},
        {"id": "clean_sales",   "name": "Cleaned Sales",           "type": "staging"},
        {"id": "clean_events",  "name": "Cleaned Events",          "type": "staging"},
        {"id": "sales_kpis",    "name": "Sales KPI Aggregator",    "type": "aggregated"},
        {"id": "user_segments", "name": "User Segmentation",       "type": "aggregated"},
        {"id": "churn_model",   "name": "Churn Prediction Model",  "type": "ml_input"},
        {"id": "revenue_dash",  "name": "Revenue Dashboard",       "type": "dashboard"},
        {"id": "exec_report",   "name": "Executive Report",        "type": "dashboard"},
    ],
    "edges": [
        {"source": "raw_sales",     "target": "clean_sales"},
        {"source": "raw_crm",       "target": "clean_sales"},
        {"source": "raw_events",    "target": "clean_events"},
        {"source": "clean_sales",   "target": "sales_kpis"},
        {"source": "clean_events",  "target": "user_segments"},
        {"source": "clean_events",  "target": "churn_model"},
        {"source": "sales_kpis",    "target": "revenue_dash"},
        {"source": "sales_kpis",    "target": "exec_report"},
        {"source": "user_segments", "target": "churn_model"},
        {"source": "user_segments", "target": "revenue_dash"},
    ],
    "failure_events": [
        {"node": "clean_sales",  "offset_hours": -48},
        {"node": "raw_crm",      "offset_hours": -24},
        {"node": "churn_model",  "offset_hours": -6},
    ],
}

PIPELINE_2 = {
    "id": "seed-pipeline-002",
    "name": "E-Commerce Data Lakehouse Pipeline",
    "nodes": [
        # Sources
        {"id": "src_orders",       "name": "Orders DB (Postgres CDC)",    "type": "source"},
        {"id": "src_clickstream",  "name": "Clickstream Kafka Topic",     "type": "source"},
        {"id": "src_inventory",    "name": "Inventory API Feed",          "type": "source"},
        {"id": "src_returns",      "name": "Returns & Refunds Feed",      "type": "source"},
        # Ingestion / Staging
        {"id": "ingest_orders",    "name": "Order Ingestion (Bronze)",    "type": "staging"},
        {"id": "ingest_clicks",    "name": "Click Ingestion (Bronze)",    "type": "staging"},
        {"id": "ingest_inventory", "name": "Inventory Ingestion (Bronze)","type": "staging"},
        # Transformation
        {"id": "silver_orders",    "name": "Cleaned Orders (Silver)",     "type": "staging"},
        {"id": "silver_sessions",  "name": "Session Rollup (Silver)",     "type": "staging"},
        {"id": "silver_inventory", "name": "Inventory Snapshot (Silver)", "type": "staging"},
        # Aggregation / Gold
        {"id": "gold_revenue",     "name": "Revenue Aggregator (Gold)",   "type": "aggregated"},
        {"id": "gold_funnel",      "name": "Conversion Funnel (Gold)",    "type": "aggregated"},
        {"id": "gold_inventory",   "name": "Stock Alerts (Gold)",         "type": "aggregated"},
        # ML
        {"id": "ml_recommend",     "name": "Recommendation Model",        "type": "ml_input"},
        {"id": "ml_forecast",      "name": "Demand Forecast Model",       "type": "ml_input"},
        # Serving / Dashboard
        {"id": "dash_ops",         "name": "Operations Dashboard",        "type": "dashboard"},
        {"id": "dash_marketing",   "name": "Marketing Dashboard",         "type": "dashboard"},
        {"id": "dash_exec",        "name": "Executive KPI Report",        "type": "dashboard"},
    ],
    "edges": [
        {"source": "src_orders",       "target": "ingest_orders"},
        {"source": "src_clickstream",  "target": "ingest_clicks"},
        {"source": "src_inventory",    "target": "ingest_inventory"},
        {"source": "src_returns",      "target": "ingest_orders"},
        {"source": "ingest_orders",    "target": "silver_orders"},
        {"source": "ingest_clicks",    "target": "silver_sessions"},
        {"source": "ingest_inventory", "target": "silver_inventory"},
        {"source": "silver_orders",    "target": "gold_revenue"},
        {"source": "silver_orders",    "target": "gold_funnel"},
        {"source": "silver_sessions",  "target": "gold_funnel"},
        {"source": "silver_sessions",  "target": "ml_recommend"},
        {"source": "silver_inventory", "target": "gold_inventory"},
        {"source": "silver_inventory", "target": "ml_forecast"},
        {"source": "gold_revenue",     "target": "dash_exec"},
        {"source": "gold_revenue",     "target": "dash_ops"},
        {"source": "gold_funnel",      "target": "dash_marketing"},
        {"source": "gold_inventory",   "target": "dash_ops"},
        {"source": "ml_recommend",     "target": "dash_marketing"},
        {"source": "ml_forecast",      "target": "dash_ops"},
        {"source": "ml_forecast",      "target": "dash_exec"},
    ],
    "failure_events": [
        {"node": "ingest_orders",   "offset_hours": -72},
        {"node": "silver_orders",   "offset_hours": -48},
        {"node": "src_inventory",   "offset_hours": -12},
        {"node": "ml_forecast",     "offset_hours": -3},
    ],
}

PIPELINES = [PIPELINE_1, PIPELINE_2]


# ─────────────────────────────────────────────────────────────────────────────
# Seeder
# ─────────────────────────────────────────────────────────────────────────────

def ensure_tables():
    """Create tables if they don't exist yet."""
    Base.metadata.create_all(bind=engine)
    log.info("Tables verified/created.")


def seed_pipeline(db, pipeline_def: dict):
    """Seed a single pipeline definition. Idempotent."""
    pipeline_id = pipeline_def["id"]

    # Check if already seeded
    existing = db.query(Pipeline).filter(Pipeline.id == pipeline_id).first()
    if existing:
        log.info(f"  Pipeline '{pipeline_def['name']}' already exists — skipping.")
        return

    # Insert Pipeline
    db_pipeline = Pipeline(id=pipeline_id, name=pipeline_def["name"])
    db.add(db_pipeline)

    # Insert Nodes
    for node in pipeline_def["nodes"]:
        db_node = PipelineNode(
            id=f"{pipeline_id}_{node['id']}",
            pipeline_id=pipeline_id,
            name=node["name"],
            type=node["type"],
        )
        db.add(db_node)

    # Insert Edges
    for edge in pipeline_def["edges"]:
        db_edge = PipelineEdge(
            pipeline_id=pipeline_id,
            source_id=f"{pipeline_id}_{edge['source']}",
            target_id=f"{pipeline_id}_{edge['target']}",
        )
        db.add(db_edge)

    # Insert sample FailureEvents
    for event in pipeline_def.get("failure_events", []):
        ts = datetime.utcnow() + timedelta(hours=event["offset_hours"])
        db_event = FailureEvent(
            pipeline_id=pipeline_id,
            failed_node_id=f"{pipeline_id}_{event['node']}",
            timestamp=ts,
        )
        db.add(db_event)

    db.commit()
    log.info(
        f"  ✓ Seeded '{pipeline_def['name']}' "
        f"({len(pipeline_def['nodes'])} nodes, "
        f"{len(pipeline_def['edges'])} edges, "
        f"{len(pipeline_def.get('failure_events', []))} failure events)"
    )


def run():
    ensure_tables()

    db = SessionLocal()
    try:
        log.info("Starting seed...")
        for pipeline in PIPELINES:
            seed_pipeline(db, pipeline)
        log.info("Seed complete. ✓")
    except Exception as e:
        db.rollback()
        log.error(f"Seed failed: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    run()
