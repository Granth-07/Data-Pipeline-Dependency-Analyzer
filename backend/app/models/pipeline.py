from sqlalchemy import (
    Column, String, DateTime, ForeignKey,
    Boolean, Float, Integer, JSON, Text
)
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import relationship
import uuid
from datetime import datetime, timezone

Base = declarative_base()


class Pipeline(Base):
    __tablename__ = "pipelines"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    # Rich pipeline metadata
    domain = Column(String, nullable=True)
    description = Column(Text, nullable=True)
    environment = Column(String, nullable=True)
    schedule = Column(String, nullable=True)
    created_by = Column(String, nullable=True)
    version = Column(String, default="1.0")
    tags = Column(JSON, nullable=True)
    extra_metadata = Column(JSON, nullable=True)

    nodes = relationship("PipelineNode", back_populates="pipeline", cascade="all, delete-orphan")
    edges = relationship("PipelineEdge", back_populates="pipeline", cascade="all, delete-orphan")
    events = relationship("FailureEvent", back_populates="pipeline", cascade="all, delete-orphan")
    metrics_snapshots = relationship("NodeMetricsSnapshot", back_populates="pipeline", cascade="all, delete-orphan")
    log_summaries = relationship("LogAnalyticsSummary", back_populates="pipeline", cascade="all, delete-orphan")


class PipelineNode(Base):
    __tablename__ = "pipeline_nodes"

    id = Column(String, primary_key=True)
    pipeline_id = Column(String, ForeignKey("pipelines.id"), primary_key=True)
    name = Column(String, nullable=False)
    type = Column(String, nullable=False)
    # Queryable first-class columns
    layer = Column(String, nullable=True)
    owner = Column(String, default="Unknown")
    team = Column(String, nullable=True)
    domain = Column(String, nullable=True)
    description = Column(Text, nullable=True)
    priority = Column(String, nullable=True)
    sla = Column(String, default="Unknown")
    is_business_critical = Column(Boolean, default=False)
    compute_engine = Column(String, nullable=True)
    storage = Column(String, nullable=True)
    # Flexible metadata blob for all remaining optional fields
    extra_data = Column("metadata", JSON, nullable=True)

    pipeline = relationship("Pipeline", back_populates="nodes")


class PipelineEdge(Base):
    __tablename__ = "pipeline_edges"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    pipeline_id = Column(String, ForeignKey("pipelines.id"))
    source_id = Column(String, nullable=False)
    target_id = Column(String, nullable=False)
    # Rich edge metadata
    relationship_type = Column(String, nullable=True)
    criticality = Column(String, nullable=True)
    is_blocking = Column(Boolean, default=True)
    extra_data = Column("metadata", JSON, nullable=True)

    pipeline = relationship("Pipeline", back_populates="edges")


class FailureEvent(Base):
    __tablename__ = "failure_events"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    pipeline_id = Column(String, ForeignKey("pipelines.id"))
    failed_node_id = Column(String)
    timestamp = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    # Richer event tracking
    downstream_count = Column(Integer, default=0)
    upstream_count = Column(Integer, default=0)
    blast_radius_score = Column(Float, default=0.0)
    cascade_depth = Column(Integer, default=0)
    severity = Column(String, default="low")
    analysis_metadata = Column(JSON, nullable=True)

    pipeline = relationship("Pipeline", back_populates="events")


class NodeMetricsSnapshot(Base):
    __tablename__ = "node_metrics_snapshots"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    pipeline_id = Column(String, ForeignKey("pipelines.id"))
    node_id = Column(String, nullable=False)
    snapshot_time = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    total_runs = Column(Integer, default=0)
    failure_count = Column(Integer, default=0)
    avg_runtime_ms = Column(Float, nullable=True)
    success_rate = Column(Float, nullable=True)
    sla_breach_pct = Column(Float, nullable=True)

    pipeline = relationship("Pipeline", back_populates="metrics_snapshots")


class LogAnalyticsSummary(Base):
    __tablename__ = "log_analytics_summaries"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    pipeline_id = Column(String, ForeignKey("pipelines.id"), nullable=True)
    analyzed_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    total_events = Column(Integer, default=0)
    top_unstable_nodes = Column(JSON, nullable=True)
    per_layer_stats = Column(JSON, nullable=True)
    overall_failure_rate = Column(Float, nullable=True)

    pipeline = relationship("Pipeline", back_populates="log_summaries")
