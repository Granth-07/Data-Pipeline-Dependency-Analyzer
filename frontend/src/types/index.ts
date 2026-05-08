export type NodeStatus = "idle" | "failed" | "affected" | "root_cause" | "healthy";
export type NodeType = "source" | "staging" | "aggregated" | "dashboard" | "ml_input";

export interface PipelineNode {
  id: string;
  label: string;
  type: NodeType;
  owner: string;
  sla: string;
  status: NodeStatus;
}

export interface PipelineEdge {
  source: string;
  target: string;
}

export interface PipelineGraph {
  pipeline_id: string;
  nodes: PipelineNode[];
  edges: PipelineEdge[];
  topological_order: string[];
}

export interface AnalysisResult {
  failed_node: string;
  upstream: string[];
  downstream: string[];
  node_statuses: Record<string, NodeStatus>;
  summary: {
    total_nodes: number;
    affected_nodes: number;
    upstream_nodes: number;
    downstream_nodes: number;
  };
  is_root_source: boolean;
}

export interface NodeStats {
  node_id: string;
  failure_count: number;
  total_runs: number;
  success_rate: number;
  avg_duration_ms: number;
}
