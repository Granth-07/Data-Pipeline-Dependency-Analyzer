import uuid
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional

from app.db.session import get_db
from app.graph.parser import PipelineParser
from app.graph.engine import GraphEngine
from app.repositories.pipeline_repo import PipelineRepository
from app.services.graph_service import GraphService
from app.services.analysis_service import AnalysisService
from app.schemas.pipeline import (
    AnalyzeRequest, AnalysisResponse, UploadResponse,
    PipelineGraphResponse, GraphNodeResponse, GraphSummary,
    SimulateDelayRequest, SimulateDelayResponse,
    SimulateQualityDropRequest, SimulateQualityDropResponse,
)

router = APIRouter()
repo = PipelineRepository()


# ── Upload ─────────────────────────────────────────────────────────────────

@router.post("/pipeline/upload", response_model=UploadResponse)
async def upload_pipeline(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    content = await file.read()
    config = PipelineParser.parse_file(content.decode("utf-8"), file.filename)
    G = GraphEngine.build_graph(config)
    GraphEngine.validate_dag(G)
    pipeline_id = str(uuid.uuid4())
    pipeline = repo.create_pipeline(db, config, pipeline_id)
    summary = GraphEngine.get_graph_stats(G)
    return UploadResponse(
        pipeline_id=pipeline_id,
        name=config.name,
        node_count=len(config.nodes),
        edge_count=len(config.edges),
        is_valid_dag=True,
        summary=summary,
    )


# ── Graph ──────────────────────────────────────────────────────────────────

@router.get("/pipeline/{pipeline_id}/graph", response_model=PipelineGraphResponse)
def get_pipeline_graph(pipeline_id: str, db: Session = Depends(get_db)):
    pipeline = repo.get_pipeline(db, pipeline_id)
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    G = GraphService.build_graph_from_pipeline(pipeline)
    return GraphService.build_full_graph_response(pipeline, G)


# ── Analyze ────────────────────────────────────────────────────────────────

@router.post("/pipeline/{pipeline_id}/analyze", response_model=AnalysisResponse)
def analyze_pipeline(
    pipeline_id: str,
    request: AnalyzeRequest,
    db: Session = Depends(get_db),
):
    pipeline = repo.get_pipeline(db, pipeline_id)
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")

    target_node = request.get_node
    if not target_node:
        raise HTTPException(status_code=400, detail="Provide 'failed_node' or 'node_id'")

    G = GraphService.build_graph_from_pipeline(pipeline)
    result = AnalysisService.run_full_analysis(G, target_node, pipeline)

    repo.save_failure_event(
        db, pipeline_id, target_node,
        downstream_count=len(result.downstream),
        upstream_count=len(result.upstream),
        blast_radius_score=result.blast_radius_score,
        cascade_depth=result.cascade_depth,
        severity=result.severity,
        analysis_metadata={
            "counts_by_type": result.counts_by_type,
            "counts_by_owner": result.counts_by_owner,
            "impacted_critical_nodes": result.impacted_critical_nodes,
        },
    )
    return result


# ── History ────────────────────────────────────────────────────────────────

@router.get("/pipeline/{pipeline_id}/history")
def get_pipeline_history(pipeline_id: str, db: Session = Depends(get_db)):
    events = repo.get_failure_history(db, pipeline_id)
    return [
        {
            "event_id": e.id,
            "failed_node": e.failed_node_id,
            "downstream_count": e.downstream_count or 0,
            "upstream_count": e.upstream_count or 0,
            "blast_radius_score": e.blast_radius_score or 0.0,
            "cascade_depth": e.cascade_depth or 0,
            "severity": e.severity or "low",
            "timestamp": e.timestamp,
        }
        for e in events
    ]


# ── Summary ────────────────────────────────────────────────────────────────

@router.get("/pipeline/{pipeline_id}/summary")
def get_pipeline_summary(pipeline_id: str, db: Session = Depends(get_db)):
    pipeline = repo.get_pipeline(db, pipeline_id)
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    G = GraphService.build_graph_from_pipeline(pipeline)
    summary = GraphEngine.get_graph_stats(G)
    critical_path = GraphEngine.get_critical_path(G)
    return {
        "pipeline_id": pipeline_id,
        "name": pipeline.name,
        "domain": pipeline.domain,
        "description": pipeline.description,
        "environment": pipeline.environment,
        "schedule": pipeline.schedule,
        "created_by": pipeline.created_by,
        "version": pipeline.version,
        "created_at": pipeline.created_at,
        "tags": pipeline.tags,
        "summary": summary,
        "critical_path": critical_path,
    }


# ── Node Detail ────────────────────────────────────────────────────────────

@router.get("/pipeline/{pipeline_id}/node/{node_id}", response_model=GraphNodeResponse)
def get_node_detail(pipeline_id: str, node_id: str, db: Session = Depends(get_db)):
    pipeline = repo.get_pipeline(db, pipeline_id)
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    db_node = repo.get_node(db, pipeline_id, node_id)
    if not db_node:
        raise HTTPException(status_code=404, detail="Node not found")
    meta = db_node.extra_data or {}
    return GraphNodeResponse(
        id=db_node.id, label=db_node.name, type=db_node.type,
        layer=db_node.layer, owner=db_node.owner or "Unknown",
        team=db_node.team, domain=db_node.domain, description=db_node.description,
        status="idle", priority=db_node.priority, sla=db_node.sla or "Unknown",
        is_business_critical=db_node.is_business_critical or False,
        compute_engine=db_node.compute_engine, storage=db_node.storage,
        tags=meta.get("tags"), metadata=meta,
    )


# ── Layers ─────────────────────────────────────────────────────────────────

@router.get("/pipeline/{pipeline_id}/layers")
def get_pipeline_layers(pipeline_id: str, db: Session = Depends(get_db)):
    pipeline = repo.get_pipeline(db, pipeline_id)
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    return {"pipeline_id": pipeline_id, "layers": GraphService.get_layer_groups(pipeline)}


# ── Critical Path ──────────────────────────────────────────────────────────

@router.get("/pipeline/{pipeline_id}/critical-path")
def get_critical_path(pipeline_id: str, db: Session = Depends(get_db)):
    pipeline = repo.get_pipeline(db, pipeline_id)
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    G = GraphService.build_graph_from_pipeline(pipeline)
    path = GraphEngine.get_critical_path(G)
    return {"pipeline_id": pipeline_id, "critical_path": path, "length": len(path)}


# ── Search ─────────────────────────────────────────────────────────────────

@router.get("/pipeline/{pipeline_id}/search")
def search_nodes(
    pipeline_id: str,
    q: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
):
    pipeline = repo.get_pipeline(db, pipeline_id)
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    q_lower = q.lower()
    matched = [
        {"id": n.id, "label": n.name, "type": n.type, "owner": n.owner}
        for n in pipeline.nodes
        if q_lower in n.id.lower() or q_lower in (n.name or "").lower()
        or q_lower in (n.owner or "").lower() or q_lower in (n.team or "").lower()
    ]
    return {"pipeline_id": pipeline_id, "query": q, "results": matched}


# ── Simulate Delay ─────────────────────────────────────────────────────────

@router.post("/pipeline/{pipeline_id}/simulate-delay", response_model=SimulateDelayResponse)
def simulate_delay(
    pipeline_id: str,
    request: SimulateDelayRequest,
    db: Session = Depends(get_db),
):
    pipeline = repo.get_pipeline(db, pipeline_id)
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    G = GraphService.build_graph_from_pipeline(pipeline)
    if request.node_id not in G:
        raise HTTPException(status_code=404, detail="Node not found")
    result = GraphEngine.simulate_delay(G, request.node_id, request.delay_sec)
    return SimulateDelayResponse(
        node_id=request.node_id,
        delay_sec=request.delay_sec,
        **result,
    )


# ── Simulate Quality Drop ──────────────────────────────────────────────────

@router.post("/pipeline/{pipeline_id}/simulate-quality-drop", response_model=SimulateQualityDropResponse)
def simulate_quality_drop(
    pipeline_id: str,
    request: SimulateQualityDropRequest,
    db: Session = Depends(get_db),
):
    pipeline = repo.get_pipeline(db, pipeline_id)
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    G = GraphService.build_graph_from_pipeline(pipeline)
    if request.node_id not in G:
        raise HTTPException(status_code=404, detail="Node not found")
    result = GraphEngine.simulate_quality_drop(G, request.node_id, request.quality_drop_pct)
    return SimulateQualityDropResponse(
        node_id=request.node_id,
        quality_drop_pct=request.quality_drop_pct,
        **result,
    )
