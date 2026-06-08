from pydantic import BaseModel, Field
from typing import List, Dict, Optional, Any
from enum import Enum


# ── Enums ─────────────────────────────────────────────────────────────────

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


# ── Input Schemas ──────────────────────────────────────────────────────────

class NodeInput(BaseModel):
    """Accepts both legacy simple schema and rich enterprise schema."""
    id: str
    label: Optional[str] = None          # rich format
    name: Optional[str] = None           # legacy format
    type: NodeType
    # Queryable first-class columns
    layer: Optional[str] = None
    owner: str = "Unknown"
    team: Optional[str] = None
    domain: Optional[str] = None
    description: Optional[str] = None
    status: NodeStatus = NodeStatus.idle
    priority: Optional[str] = None
    sla: str = "Unknown"
    is_business_critical: bool = False
    compute_engine: Optional[str] = None
    storage: Optional[str] = None
    # Stored in metadata JSON
    runtime_sec: Optional[float] = None
    avg_runtime_sec: Optional[float] = None
    last_run_at: Optional[str] = None
    next_run_at: Optional[str] = None
    freshness_min: Optional[int] = None
    quality_score: Optional[float] = None
    row_count: Optional[int] = None
    schema_name: Optional[str] = None
    table_name: Optional[str] = None
    tags: Optional[List[str]] = None
    owners_contact: Optional[str] = None

    @property
    def get_name(self) -> str:
        return self.label or self.name or self.id

    def to_metadata_dict(self) -> Dict[str, Any]:
        return {k: v for k, v in {
            "runtime_sec": self.runtime_sec,
            "avg_runtime_sec": self.avg_runtime_sec,
            "last_run_at": self.last_run_at,
            "next_run_at": self.next_run_at,
            "freshness_min": self.freshness_min,
            "quality_score": self.quality_score,
            "row_count": self.row_count,
            "schema_name": self.schema_name,
            "table_name": self.table_name,
            "tags": self.tags,
            "owners_contact": self.owners_contact,
        }.items() if v is not None}


class EdgeInput(BaseModel):
    """Accepts source/target (v1) and from/to (spec) formats."""
    source: Optional[str] = None
    target: Optional[str] = None
    from_: Optional[str] = Field(None, alias="from")
    to: Optional[str] = None
    # Rich edge metadata
    relationship_type: Optional[str] = None
    latency_sec: Optional[float] = None
    criticality: Optional[str] = None
    data_contract: Optional[str] = None
    schema_dependency: Optional[str] = None
    is_blocking: bool = True

    model_config = {"populate_by_name": True}

    @property
    def get_source(self) -> Optional[str]:
        return self.from_ or self.source

    @property
    def get_target(self) -> Optional[str]:
        return self.to or self.target

    def to_metadata_dict(self) -> Dict[str, Any]:
        return {k: v for k, v in {
            "relationship_type": self.relationship_type,
            "latency_sec": self.latency_sec,
            "data_contract": self.data_contract,
            "schema_dependency": self.schema_dependency,
        }.items() if v is not None}


class PipelineConfigInput(BaseModel):
    """Pipeline upload schema — backward compatible."""
    name: str
    domain: Optional[str] = None
    description: Optional[str] = None
    environment: Optional[str] = None
    schedule: Optional[str] = None
    created_by: Optional[str] = None
    tags: Optional[List[str]] = None
    version: Optional[str] = "1.0"
    nodes: List[NodeInput]
    edges: List[EdgeInput]


# ── Analysis Schemas ───────────────────────────────────────────────────────

class AnalyzeRequest(BaseModel):
    failed_node: Optional[str] = None
    node_id: Optional[str] = None

    @property
    def get_node(self) -> Optional[str]:
        return self.node_id or self.failed_node


class AnalysisSummary(BaseModel):
    total_affected: int
    source_count: int
    staging_count: int
    aggregated_count: int
    dashboard_count: int
    ml_count: int


class AnalysisResponse(BaseModel):
    """Core response — backward compatible with original contract."""
    failed_node: str
    upstream: List[str]
    downstream: List[str]
    node_statuses: Dict[str, NodeStatus]
    summary: AnalysisSummary
    is_root_source: bool
    # Enterprise extensions
    root_causes: List[str] = []
    impacted_critical_nodes: List[str] = []
    blast_radius_score: float = 0.0
    cascade_depth: int = 0
    severity: str = "low"
    traversal_path: List[str] = []
    counts_by_owner: Dict[str, int] = {}
    counts_by_team: Dict[str, int] = {}
    counts_by_type: Dict[str, int] = {}


# ── Graph Response Schemas ─────────────────────────────────────────────────

class GraphNodeResponse(BaseModel):
    id: str
    label: str
    type: str
    layer: Optional[str] = None
    owner: str = "Unknown"
    team: Optional[str] = None
    domain: Optional[str] = None
    description: Optional[str] = None
    status: str = "idle"
    priority: Optional[str] = None
    sla: str = "Unknown"
    is_business_critical: bool = False
    compute_engine: Optional[str] = None
    storage: Optional[str] = None
    tags: Optional[List[str]] = None
    quality_score: Optional[float] = None
    freshness_min: Optional[int] = None
    runtime_sec: Optional[float] = None
    schema_name: Optional[str] = None
    table_name: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None


class GraphSummary(BaseModel):
    node_count: int
    edge_count: int
    root_nodes: List[str]
    leaf_nodes: List[str]
    max_depth: int
    critical_node_count: int
    healthy_count: int = 0
    affected_count: int = 0
    failed_count: int = 0
    layer_distribution: Dict[str, int] = {}


class PipelineGraphResponse(BaseModel):
    pipeline_id: str
    name: str
    nodes: List[GraphNodeResponse]
    edges: List[Dict[str, Any]]   # [{from, to, ...}]
    topological_order: List[str]
    summary: GraphSummary
    layers: Dict[str, List[str]] = {}


# ── Upload Response ────────────────────────────────────────────────────────

class UploadResponse(BaseModel):
    pipeline_id: str
    name: str
    node_count: int
    edge_count: int
    is_valid_dag: bool
    summary: Optional[GraphSummary] = None


# ── Spark Analytics ────────────────────────────────────────────────────────

class NodeStats(BaseModel):
    """Original NodeStats — preserved for backward compat."""
    node_id: str
    failure_count: int
    total_runs: int
    success_rate: float
    avg_duration_ms: float


class EnrichedNodeStats(NodeStats):
    sla_breach_pct: float = 0.0
    runtime_spike_count: int = 0
    layer: Optional[str] = None
    owner: Optional[str] = None
    team: Optional[str] = None


class SparkAnalyticsResponse(BaseModel):
    stats: List[EnrichedNodeStats]
    top_unstable_nodes: List[str] = []
    per_layer_stats: Dict[str, Any] = {}
    total_events: int = 0
    overall_failure_rate: float = 0.0


# ── Simulation Schemas ─────────────────────────────────────────────────────

class SimulateDelayRequest(BaseModel):
    node_id: str
    delay_sec: float


class SimulateDelayResponse(BaseModel):
    node_id: str
    delay_sec: float
    propagated_to: List[str]
    estimated_total_delay_sec: float
    affected_sla_nodes: List[str]


class SimulateQualityDropRequest(BaseModel):
    node_id: str
    quality_drop_pct: float


class SimulateQualityDropResponse(BaseModel):
    node_id: str
    quality_drop_pct: float
    propagated_to: List[str]
    critical_nodes_affected: List[str]
