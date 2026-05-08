from pydantic import BaseModel, Field
from typing import List, Dict, Optional, Any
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
    label: Optional[str] = None
    name: Optional[str] = None
    type: NodeType
    owner: str = "Unknown"
    sla: str = "Unknown"
    status: NodeStatus = NodeStatus.idle

    @property
    def get_name(self):
        return self.label or self.name or self.id

class EdgeInput(BaseModel):
    source: Optional[str] = None
    target: Optional[str] = None
    from_: Optional[str] = Field(None, alias="from")
    to: Optional[str] = None

    @property
    def get_source(self):
        return self.from_ or self.source

    @property
    def get_target(self):
        return self.to or self.target

class PipelineConfigInput(BaseModel):
    name: str
    nodes: List[NodeInput]
    edges: List[EdgeInput]

class AnalyzeRequest(BaseModel):
    failed_node: Optional[str] = None
    node_id: Optional[str] = None

    @property
    def get_node(self):
        return self.node_id or self.failed_node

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
