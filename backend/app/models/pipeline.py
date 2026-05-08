from sqlalchemy import Column, String, DateTime, ForeignKey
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

    nodes = relationship("PipelineNode", back_populates="pipeline", cascade="all, delete-orphan")
    edges = relationship("PipelineEdge", back_populates="pipeline", cascade="all, delete-orphan")
    events = relationship("FailureEvent", back_populates="pipeline", cascade="all, delete-orphan")


class PipelineNode(Base):
    __tablename__ = "pipeline_nodes"

    id = Column(String, primary_key=True) # Typically composite or UUID, but using String based on input
    pipeline_id = Column(String, ForeignKey("pipelines.id"), primary_key=True)
    name = Column(String, nullable=False)
    type = Column(String, nullable=False)

    pipeline = relationship("Pipeline", back_populates="nodes")


class PipelineEdge(Base):
    __tablename__ = "pipeline_edges"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    pipeline_id = Column(String, ForeignKey("pipelines.id"))
    source_id = Column(String, nullable=False)
    target_id = Column(String, nullable=False)

    pipeline = relationship("Pipeline", back_populates="edges")


class FailureEvent(Base):
    __tablename__ = "failure_events"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    pipeline_id = Column(String, ForeignKey("pipelines.id"))
    failed_node_id = Column(String)
    timestamp = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    pipeline = relationship("Pipeline", back_populates="events")
