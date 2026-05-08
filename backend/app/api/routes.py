import os
import networkx as nx
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.db.session import get_db
from app.models.pipeline import Pipeline, PipelineNode, PipelineEdge, FailureEvent
from app.graph.parser import PipelineParser
from app.graph.engine import GraphEngine
from app.schemas.pipeline import AnalyzeRequest, AnalysisResponse, NodeStats
from app.spark.log_analyzer import analyzer
import tempfile
import uuid


router = APIRouter()


@router.post("/pipeline/upload")
async def upload_pipeline(file: UploadFile = File(...), db: Session = Depends(get_db)):
    content = await file.read()
    content_str = content.decode("utf-8")
    config = PipelineParser.parse_file(content_str, file.filename)
    G = GraphEngine.build_graph(config)
    is_valid_dag = GraphEngine.validate_dag(G)
    pipeline_id = str(uuid.uuid4())
    db_pipeline = Pipeline(id=pipeline_id, name=config.name)
    db.add(db_pipeline)
    for node in config.nodes:
        db_node = PipelineNode(id=node.id, pipeline_id=pipeline_id, name=node.get_name, type=node.type.value)
        db.add(db_node)
    for edge in config.edges:
        db_edge = PipelineEdge(pipeline_id=pipeline_id, source_id=edge.get_source, target_id=edge.get_target)
        db.add(db_edge)
    db.commit()
    return {
        "pipeline_id": pipeline_id,
        "name": config.name,
        "node_count": len(config.nodes),
        "edge_count": len(config.edges),
        "is_valid_dag": is_valid_dag
    }


@router.get("/pipeline/{pipeline_id}/graph")
def get_pipeline_graph(pipeline_id: str, db: Session = Depends(get_db)):
    pipeline = db.query(Pipeline).filter(Pipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    nodes = [{
        "id": n.id, "label": n.name, "type": n.type,
        "owner": "Unknown", "sla": "Unknown", "status": "idle"
    } for n in pipeline.nodes]
    edges = [{"source": e.source_id, "target": e.target_id} for e in pipeline.edges]
    G = nx.DiGraph()
    for n in nodes:
        G.add_node(n["id"], name=n["label"], type=n["type"])
    for e in edges:
        G.add_edge(e["source"], e["target"])
    try:
        topological_order = list(nx.topological_sort(G))
    except nx.NetworkXUnfeasible:
        topological_order = []
    return {
        "pipeline_id": pipeline_id,
        "nodes": nodes,
        "edges": edges,
        "topological_order": topological_order
    }


@router.post("/pipeline/{pipeline_id}/analyze", response_model=AnalysisResponse)
def analyze_pipeline(pipeline_id: str, request: AnalyzeRequest, db: Session = Depends(get_db)):
    pipeline = db.query(Pipeline).filter(Pipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    G = nx.DiGraph()
    for n in pipeline.nodes:
        G.add_node(n.id, name=n.name, type=n.type)
    for e in pipeline.edges:
        G.add_edge(e.source_id, e.target_id)
    target_node = request.get_node
    upstream, downstream, node_statuses, summary, is_root_source = GraphEngine.analyze_failure(G, target_node)
    event = FailureEvent(pipeline_id=pipeline_id, failed_node_id=target_node)
    db.add(event)
    db.commit()
    return AnalysisResponse(
        failed_node=target_node,
        upstream=upstream,
        downstream=downstream,
        node_statuses=node_statuses,
        summary=summary,
        is_root_source=is_root_source
    )


@router.get("/pipeline/{pipeline_id}/history")
def get_pipeline_history(pipeline_id: str, db: Session = Depends(get_db)):
    events = db.query(FailureEvent).filter(FailureEvent.pipeline_id == pipeline_id).all()
    return [{"id": e.id, "failed_node_id": e.failed_node_id, "timestamp": e.timestamp} for e in events]


@router.post("/spark/analyze-logs", response_model=List[NodeStats])
async def analyze_spark_logs(file: UploadFile = File(...)):
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are supported")
    content = await file.read()
    with tempfile.NamedTemporaryFile(delete=False, suffix=".csv") as temp_file:
        temp_file.write(content)
        temp_file_path = temp_file.name
    try:
        stats = analyzer.analyze_logs(temp_file_path)
        return stats
    finally:
        if os.path.exists(temp_file_path):
            os.remove(temp_file_path)