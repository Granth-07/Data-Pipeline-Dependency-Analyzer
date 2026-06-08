from sqlalchemy.orm import Session
from typing import List, Optional
import uuid

from app.models.pipeline import Pipeline, PipelineNode, PipelineEdge, FailureEvent
from app.schemas.pipeline import PipelineConfigInput


class PipelineRepository:

    @staticmethod
    def get_pipeline(db: Session, pipeline_id: str) -> Optional[Pipeline]:
        return db.query(Pipeline).filter(Pipeline.id == pipeline_id).first()

    @staticmethod
    def create_pipeline(db: Session, config: PipelineConfigInput, pipeline_id: str) -> Pipeline:
        """Persist pipeline, nodes, and edges from parsed config."""
        db_pipeline = Pipeline(
            id=pipeline_id,
            name=config.name,
            domain=config.domain,
            description=config.description,
            environment=config.environment,
            schedule=config.schedule,
            created_by=config.created_by,
            version=config.version or "1.0",
            tags=config.tags,
        )
        db.add(db_pipeline)

        for node in config.nodes:
            db_node = PipelineNode(
                id=node.id,
                pipeline_id=pipeline_id,
                name=node.get_name,
                type=node.type.value,
                layer=node.layer,
                owner=node.owner,
                team=node.team,
                domain=node.domain,
                description=node.description,
                priority=node.priority,
                sla=node.sla,
                is_business_critical=node.is_business_critical,
                compute_engine=node.compute_engine,
                storage=node.storage,
                extra_data=node.to_metadata_dict(),
            )
            db.add(db_node)

        for edge in config.edges:
            db_edge = PipelineEdge(
                pipeline_id=pipeline_id,
                source_id=edge.get_source,
                target_id=edge.get_target,
                relationship_type=edge.relationship_type,
                criticality=edge.criticality,
                is_blocking=edge.is_blocking,
                extra_data=edge.to_metadata_dict(),
            )
            db.add(db_edge)

        db.commit()
        db.refresh(db_pipeline)
        return db_pipeline

    @staticmethod
    def save_failure_event(
        db: Session,
        pipeline_id: str,
        failed_node_id: str,
        downstream_count: int = 0,
        upstream_count: int = 0,
        blast_radius_score: float = 0.0,
        cascade_depth: int = 0,
        severity: str = "low",
        analysis_metadata: Optional[dict] = None,
    ) -> FailureEvent:
        event = FailureEvent(
            pipeline_id=pipeline_id,
            failed_node_id=failed_node_id,
            downstream_count=downstream_count,
            upstream_count=upstream_count,
            blast_radius_score=blast_radius_score,
            cascade_depth=cascade_depth,
            severity=severity,
            analysis_metadata=analysis_metadata or {},
        )
        db.add(event)
        db.commit()
        return event

    @staticmethod
    def get_failure_history(db: Session, pipeline_id: str) -> List[FailureEvent]:
        return (
            db.query(FailureEvent)
            .filter(FailureEvent.pipeline_id == pipeline_id)
            .order_by(FailureEvent.timestamp.desc())
            .all()
        )

    @staticmethod
    def get_node(db: Session, pipeline_id: str, node_id: str) -> Optional[PipelineNode]:
        return (
            db.query(PipelineNode)
            .filter(PipelineNode.pipeline_id == pipeline_id, PipelineNode.id == node_id)
            .first()
        )
