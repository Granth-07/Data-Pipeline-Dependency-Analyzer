import networkx as nx
from fastapi import HTTPException
from typing import List, Dict, Any, Tuple, Optional
from app.schemas.pipeline import (
    PipelineConfigInput, NodeStatus, AnalysisSummary, GraphSummary
)


class GraphEngine:

    # ── Graph Construction ─────────────────────────────────────────────────

    @staticmethod
    def build_graph(config: PipelineConfigInput) -> nx.DiGraph:
        """Build a NetworkX DiGraph from parsed pipeline config."""
        G = nx.DiGraph()
        for node in config.nodes:
            G.add_node(node.id, name=node.get_name, type=node.type.value,
                       layer=node.layer, owner=node.owner, team=node.team,
                       is_business_critical=node.is_business_critical,
                       sla=node.sla, priority=node.priority)
        for edge in config.edges:
            src = edge.get_source
            tgt = edge.get_target
            if src not in G.nodes or tgt not in G.nodes:
                raise HTTPException(status_code=400, detail=f"Invalid edge: {src} -> {tgt}")
            G.add_edge(src, tgt,
                       criticality=edge.criticality,
                       is_blocking=edge.is_blocking,
                       latency_sec=edge.latency_sec or 0.0)
        return G

    # ── DAG Validation ─────────────────────────────────────────────────────

    @staticmethod
    def validate_dag(G: nx.DiGraph) -> bool:
        """Validate graph is a DAG. Raises HTTP 422 on cycle."""
        if not nx.is_directed_acyclic_graph(G):
            try:
                cycle = nx.find_cycle(G)
                raise HTTPException(
                    status_code=422,
                    detail=f"Pipeline contains a cycle: {list(cycle)}"
                )
            except nx.NetworkXNoCycle:
                raise HTTPException(status_code=422, detail="Pipeline contains a cycle")
        return True

    # ── Core BFS / DFS ─────────────────────────────────────────────────────

    @staticmethod
    def get_downstream(G: nx.DiGraph, node_id: str) -> List[str]:
        """BFS — all nodes reachable downstream from node_id."""
        if node_id not in G:
            return []
        edges = list(nx.bfs_edges(G, source=node_id))
        return [v for _, v in edges]

    @staticmethod
    def get_upstream(G: nx.DiGraph, node_id: str) -> List[str]:
        """DFS on reversed graph — all upstream ancestors of node_id."""
        if node_id not in G:
            return []
        rev_G = G.reverse(copy=False)
        edges = list(nx.dfs_edges(rev_G, source=node_id))
        return [v for _, v in edges]

    # ── Structural Helpers ─────────────────────────────────────────────────

    @staticmethod
    def get_root_nodes(G: nx.DiGraph) -> List[str]:
        """Nodes with no incoming edges (source nodes)."""
        return [n for n in G.nodes if G.in_degree(n) == 0]

    @staticmethod
    def get_leaf_nodes(G: nx.DiGraph) -> List[str]:
        """Nodes with no outgoing edges (sink nodes)."""
        return [n for n in G.nodes if G.out_degree(n) == 0]

    @staticmethod
    def get_critical_path(G: nx.DiGraph) -> List[str]:
        """Longest path through the DAG (critical execution path)."""
        if len(G.nodes) == 0:
            return []
        try:
            return list(nx.dag_longest_path(G))
        except Exception:
            return []

    @staticmethod
    def get_max_depth(G: nx.DiGraph) -> int:
        """Length of the longest path."""
        if len(G.nodes) == 0:
            return 0
        try:
            return nx.dag_longest_path_length(G)
        except Exception:
            return 0

    @staticmethod
    def compute_blast_radius_score(
        G: nx.DiGraph,
        failed_node: str,
        downstream: List[str],
        upstream: List[str],
    ) -> float:
        """
        Score from 0.0 to 1.0 measuring impact severity.
        Weighted by: downstream ratio, upstream ratio, critical node count.
        """
        total = len(G.nodes)
        if total == 0:
            return 0.0
        critical_affected = sum(
            1 for n in downstream
            if G.nodes[n].get("is_business_critical", False)
        )
        raw = (len(downstream) / total) * 0.6 + (len(upstream) / total) * 0.2 + (critical_affected / max(1, total)) * 0.2
        return round(min(raw, 1.0), 4)

    @staticmethod
    def compute_cascade_depth(G: nx.DiGraph, failed_node: str) -> int:
        """Max depth of the downstream subgraph from failed_node."""
        if failed_node not in G:
            return 0
        sub = nx.bfs_tree(G, failed_node)
        if len(sub.nodes) <= 1:
            return 0
        try:
            return nx.dag_longest_path_length(sub)
        except Exception:
            return 0

    # ── Graph Statistics ───────────────────────────────────────────────────

    @staticmethod
    def get_graph_stats(G: nx.DiGraph, statuses: Dict[str, str] = None) -> GraphSummary:
        """Compute structural summary statistics for the graph."""
        root_nodes = GraphEngine.get_root_nodes(G)
        leaf_nodes = GraphEngine.get_leaf_nodes(G)
        max_depth = GraphEngine.get_max_depth(G)
        critical_count = sum(
            1 for n in G.nodes
            if G.nodes[n].get("is_business_critical", False)
        )
        layer_dist: Dict[str, int] = {}
        for n in G.nodes:
            layer = G.nodes[n].get("layer") or G.nodes[n].get("type", "unknown")
            layer_dist[layer] = layer_dist.get(layer, 0) + 1

        healthy_count = 0
        affected_count = 0
        failed_count = 0
        
        if statuses:
            for s in statuses.values():
                if s == "failed":
                    failed_count += 1
                elif s == "affected":
                    affected_count += 1
                elif s == "healthy":
                    healthy_count += 1
        else:
            healthy_count = len(G.nodes)

        return GraphSummary(
            node_count=len(G.nodes),
            edge_count=len(G.edges),
            root_nodes=root_nodes,
            leaf_nodes=leaf_nodes,
            max_depth=max_depth,
            critical_node_count=critical_count,
            healthy_count=healthy_count,
            affected_count=affected_count,
            failed_count=failed_count,
            layer_distribution=layer_dist,
        )

    # ── Failure Analysis ───────────────────────────────────────────────────

    @staticmethod
    def analyze_failure(
        G: nx.DiGraph,
        failed_node: str,
    ) -> Tuple[List[str], List[str], Dict[str, NodeStatus], AnalysisSummary, bool]:
        """
        Core failure analysis — BFS downstream + DFS upstream.
        Returns: (upstream, downstream, node_statuses, summary, is_root_source)
        Preserved exactly from v1.
        """
        if failed_node not in G:
            raise HTTPException(status_code=404, detail=f"Node '{failed_node}' not found in graph")

        upstream = GraphEngine.get_upstream(G, failed_node)
        downstream = GraphEngine.get_downstream(G, failed_node)

        node_statuses: Dict[str, NodeStatus] = {}
        for node in G.nodes:
            node_statuses[node] = NodeStatus.healthy
        node_statuses[failed_node] = NodeStatus.root_cause
        for node in downstream:
            node_statuses[node] = NodeStatus.affected

        summary = AnalysisSummary(
            total_affected=len(downstream),
            source_count=sum(1 for n in downstream if G.nodes[n].get("type") == "source"),
            staging_count=sum(1 for n in downstream if G.nodes[n].get("type") == "staging"),
            aggregated_count=sum(1 for n in downstream if G.nodes[n].get("type") == "aggregated"),
            dashboard_count=sum(1 for n in downstream if G.nodes[n].get("type") == "dashboard"),
            ml_count=sum(1 for n in downstream if G.nodes[n].get("type") == "ml_input"),
        )
        is_root_source = len(upstream) == 0
        return upstream, downstream, node_statuses, summary, is_root_source

    # ── Simulation Helpers ─────────────────────────────────────────────────

    @staticmethod
    def simulate_delay(
        G: nx.DiGraph, node_id: str, delay_sec: float
    ) -> Dict[str, Any]:
        """Propagate a delay through downstream nodes."""
        downstream = GraphEngine.get_downstream(G, node_id)
        total_latency = delay_sec + sum(
            G.edges[u, v].get("latency_sec", 0.0)
            for u, v in nx.bfs_edges(G, node_id)
        )
        sla_breached = [
            n for n in downstream
            if G.nodes[n].get("sla", "Unknown") != "Unknown"
        ]
        return {
            "propagated_to": downstream,
            "estimated_total_delay_sec": round(total_latency, 2),
            "affected_sla_nodes": sla_breached,
        }

    @staticmethod
    def simulate_quality_drop(
        G: nx.DiGraph, node_id: str, quality_drop_pct: float
    ) -> Dict[str, Any]:
        """Propagate a quality drop through downstream nodes."""
        downstream = GraphEngine.get_downstream(G, node_id)
        critical_affected = [
            n for n in downstream
            if G.nodes[n].get("is_business_critical", False)
        ]
        return {
            "propagated_to": downstream,
            "critical_nodes_affected": critical_affected,
        }

    # ── Severity Scoring ───────────────────────────────────────────────────

    @staticmethod
    def compute_severity(blast_score: float, cascade_depth: int) -> str:
        if blast_score >= 0.7 or cascade_depth >= 5:
            return "critical"
        elif blast_score >= 0.4 or cascade_depth >= 3:
            return "high"
        elif blast_score >= 0.2 or cascade_depth >= 1:
            return "medium"
        return "low"
