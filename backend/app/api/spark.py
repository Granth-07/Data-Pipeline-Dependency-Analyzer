import os
import tempfile
from typing import Optional

from fastapi import APIRouter, File, HTTPException, Query, UploadFile, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.pipeline import LogAnalyticsSummary
from app.schemas.pipeline import SparkAnalyticsResponse
from app.spark.log_analyzer import analyzer

router = APIRouter()


@router.post("/spark/analyze-logs", response_model=SparkAnalyticsResponse)
async def analyze_spark_logs(
    file: UploadFile = File(...),
    pipeline_id: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Analyze a CSV log file using PySpark.
    Optionally provide pipeline_id to enrich stats with layer/owner metadata.
    Returns { stats: [...], top_unstable_nodes, per_layer_stats, total_events, overall_failure_rate }
    """
    if not file.filename.endswith((".csv", ".parquet")):
        raise HTTPException(status_code=400, detail="Only .csv or .parquet files are supported")

    content = await file.read()
    with tempfile.NamedTemporaryFile(delete=False, suffix=".csv") as tmp:
        tmp.write(content)
        tmp_path = tmp.name

    try:
        # Get node metadata for layer/owner enrichment if pipeline_id provided
        node_meta = {}
        if pipeline_id:
            from app.repositories.pipeline_repo import PipelineRepository
            pipeline = PipelineRepository.get_pipeline(db, pipeline_id)
            if pipeline:
                node_meta = {
                    n.id: {"layer": n.layer or n.type, "owner": n.owner, "team": n.team}
                    for n in pipeline.nodes
                }

        response = analyzer.analyze_logs(tmp_path, node_meta)

        # Persist summary to DB if pipeline_id given
        if pipeline_id and db:
            try:
                summary_record = LogAnalyticsSummary(
                    pipeline_id=pipeline_id,
                    total_events=response.total_events,
                    top_unstable_nodes=response.top_unstable_nodes,
                    per_layer_stats=response.per_layer_stats,
                    overall_failure_rate=response.overall_failure_rate,
                )
                db.add(summary_record)
                db.commit()
            except Exception:
                pass  # Don't fail the request if persistence fails

        return response
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
