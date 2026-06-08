import networkx as nx
from typing import Dict, List, Any

from app.models.pipeline import Pipeline
from app.graph.engine import GraphEngine
from app.schemas.pipeline import AnalysisResponse, AnalysisSummary, NodeStatus


class AnalysisService:

    @staticmethod
    def run_full_analysis(
        G: nx.DiGraph,
        failed_node: str,
        pipeline: Pipeline,
    ) -> AnalysisResponse:
        """
        Run complete failure analysis combining core BFS/DFS with
        enterprise enrichment: blast radius, cascade depth, severity,
        critical nodes, owner/team/type counts.
        """
        # ── Core BFS/DFS (preserved exactly) ──────────────────────────────
        upstream, downstream, node_statuses, summary, is_root_source = \
            GraphEngine.analyze_failure(G, failed_node)

        # ── Enterprise enrichment ──────────────────────────────────────────
        blast_score = GraphEngine.compute_blast_radius_score(G, failed_node, downstream, upstream)
        cascade_depth = GraphEngine.compute_cascade_depth(G, failed_node)
        severity = GraphEngine.compute_severity(blast_score, cascade_depth)

        # Root causes = upstream nodes with no further upstream
        root_causes = [n for n in upstream if G.in_degree(n) == 0]

        # Critical nodes in blast radius
        impacted_critical = [
            n for n in downstream
            if G.nodes[n].get("is_business_critical", False)
        ]

        # Traversal path = topological order of affected subgraph
        affected_set = {failed_node} | set(downstream)
        sub = G.subgraph(affected_set)
        try:
            traversal_path = list(nx.topological_sort(sub))
        except Exception:
            traversal_path = list(affected_set)

        # Counts by owner / team / type across downstream
        counts_by_owner: Dict[str, int] = {}
        counts_by_team: Dict[str, int] = {}
        counts_by_type: Dict[str, int] = {}
        for n in downstream:
            nd = G.nodes[n]
            owner = nd.get("owner", "Unknown")
            team = nd.get("team") or "Unknown"
            ntype = nd.get("type", "unknown")
            counts_by_owner[owner] = counts_by_owner.get(owner, 0) + 1
            counts_by_team[team] = counts_by_team.get(team, 0) + 1
            counts_by_type[ntype] = counts_by_type.get(ntype, 0) + 1

        return AnalysisResponse(
            failed_node=failed_node,
            upstream=upstream,
            downstream=downstream,
            node_statuses=node_statuses,
            summary=summary,
            is_root_source=is_root_source,
            root_causes=root_causes,
            impacted_critical_nodes=impacted_critical,
            blast_radius_score=blast_score,
            cascade_depth=cascade_depth,
            severity=severity,
            traversal_path=traversal_path,
            counts_by_owner=counts_by_owner,
            counts_by_team=counts_by_team,
            counts_by_type=counts_by_type,
        )

    @staticmethod
    def build_node_metadata_map(pipeline: Pipeline) -> Dict[str, Dict]:
        """Build id → metadata dict for enriching analysis."""
        return {
            n.id: {
                "owner": n.owner,
                "team": n.team,
                "type": n.type,
                "layer": n.layer,
                "is_business_critical": n.is_business_critical,
            }
            for n in pipeline.nodes
        }
