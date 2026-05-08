import networkx as nx
from fastapi import HTTPException
from typing import List, Dict, Any, Tuple
from app.schemas.pipeline import PipelineConfigInput, NodeStatus, AnalysisSummary

class GraphEngine:
    @staticmethod
    def build_graph(config: PipelineConfigInput) -> nx.DiGraph:
        G = nx.DiGraph()
        
        for node in config.nodes:
            G.add_node(node.id, name=node.get_name, type=node.type.value)
            
        for edge in config.edges:
            src = edge.get_source
            tgt = edge.get_target
            if src not in G.nodes or tgt not in G.nodes:
                raise HTTPException(status_code=400, detail=f"Invalid edge: {src} -> {tgt}")
            G.add_edge(src, tgt)
            
        return G

    @staticmethod
    def validate_dag(G: nx.DiGraph) -> bool:
        if not nx.is_directed_acyclic_graph(G):
            try:
                cycle = nx.find_cycle(G)
                raise HTTPException(status_code=422, detail=f"Pipeline contains a cycle: {cycle}")
            except nx.NetworkXNoCycle:
                pass
        return True
        
    @staticmethod
    def get_downstream(G: nx.DiGraph, node_id: str) -> List[str]:
        if node_id not in G:
            return []
        # BFS for downstream
        edges = list(nx.bfs_edges(G, source=node_id))
        downstream_nodes = [v for u, v in edges]
        return downstream_nodes
        
    @staticmethod
    def get_upstream(G: nx.DiGraph, node_id: str) -> List[str]:
        if node_id not in G:
            return []
        # DFS on reversed graph for upstream
        rev_G = G.reverse(copy=False)
        edges = list(nx.dfs_edges(rev_G, source=node_id))
        upstream_nodes = [v for u, v in edges]
        return upstream_nodes

    @staticmethod
    def analyze_failure(G: nx.DiGraph, failed_node: str) -> Tuple[List[str], List[str], Dict[str, NodeStatus], AnalysisSummary, bool]:
        if failed_node not in G:
            raise HTTPException(status_code=404, detail="Node not found in graph")
            
        upstream = GraphEngine.get_upstream(G, failed_node)
        downstream = GraphEngine.get_downstream(G, failed_node)
        
        node_statuses = {}
        # Default all to healthy first
        for node in G.nodes:
            node_statuses[node] = NodeStatus.healthy
            
        # Failed node is root cause
        node_statuses[failed_node] = NodeStatus.root_cause
        
        # Downstream nodes are affected
        for node in downstream:
            node_statuses[node] = NodeStatus.affected
            
        # Upstream nodes are idle or healthy depending on interpretation, let's keep healthy
        
        total_nodes = len(G.nodes)
        affected_nodes = len(downstream)
        
        summary = AnalysisSummary(
            total_affected=affected_nodes,
            source_count=sum(1 for n in downstream if G.nodes[n].get("type") == "source"),
            staging_count=sum(1 for n in downstream if G.nodes[n].get("type") == "staging"),
            aggregated_count=sum(1 for n in downstream if G.nodes[n].get("type") == "aggregated"),
            dashboard_count=sum(1 for n in downstream if G.nodes[n].get("type") == "dashboard"),
            ml_count=sum(1 for n in downstream if G.nodes[n].get("type") == "ml_input")
        )
        
        is_root_source = len(upstream) == 0
        
        return upstream, downstream, node_statuses, summary, is_root_source
