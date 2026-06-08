import networkx as nx
from typing import Dict, List, Any

from app.models.pipeline import Pipeline, PipelineNode
from app.graph.engine import GraphEngine
from app.schemas.pipeline import (
    GraphSummary, GraphNodeResponse, PipelineGraphResponse
)


class GraphService:

    @staticmethod
    def build_graph_from_pipeline(pipeline: Pipeline) -> nx.DiGraph:
        """Reconstruct a NetworkX DiGraph from DB pipeline record."""
        G = nx.DiGraph()
        for n in pipeline.nodes:
            G.add_node(
                n.id,
                name=n.name, type=n.type,
                layer=n.layer, owner=n.owner,
                team=n.team, sla=n.sla,
                is_business_critical=n.is_business_critical or False,
                priority=n.priority,
            )
        for e in pipeline.edges:
            G.add_edge(
                e.source_id, e.target_id,
                criticality=e.criticality,
                is_blocking=e.is_blocking,
                latency_sec=(e.extra_data or {}).get("latency_sec", 0.0),
            )
        return G

    @staticmethod
    def get_layer_groups(pipeline: Pipeline) -> Dict[str, List[str]]:
        """Group node ids by their layer (falls back to type)."""
        layers: Dict[str, List[str]] = {}
        for n in pipeline.nodes:
            key = n.layer or n.type or "unknown"
            layers.setdefault(key, []).append(n.id)
        return layers

    @staticmethod
    def build_node_responses(pipeline: Pipeline, statuses: Dict[str, str] = None) -> List[GraphNodeResponse]:
        """Convert DB nodes to rich GraphNodeResponse list."""
        result = []
        for n in pipeline.nodes:
            meta = n.extra_data or {}
            result.append(GraphNodeResponse(
                id=n.id,
                label=n.name,
                type=n.type,
                layer=n.layer,
                owner=n.owner or "Unknown",
                team=n.team,
                domain=n.domain,
                description=n.description,
                status=(statuses or {}).get(n.id, "idle"),
                priority=n.priority,
                sla=n.sla or "Unknown",
                is_business_critical=n.is_business_critical or False,
                compute_engine=n.compute_engine,
                storage=n.storage,
                tags=meta.get("tags"),
                quality_score=meta.get("quality_score"),
                freshness_min=meta.get("freshness_min"),
                runtime_sec=meta.get("runtime_sec"),
                schema_name=meta.get("schema_name"),
                table_name=meta.get("table_name"),
                metadata={k: v for k, v in meta.items() if k not in ("tags", "quality_score", "freshness_min", "runtime_sec", "schema_name", "table_name")},
            ))
        return result

    @staticmethod
    def build_edge_responses(pipeline: Pipeline) -> List[Dict[str, Any]]:
        """Return edges using from/to keys (spec contract)."""
        result = []
        for e in pipeline.edges:
            edge_dict: Dict[str, Any] = {
                "from": e.source_id,
                "to": e.target_id,
                "source": e.source_id,
                "target": e.target_id,
            }
            if e.relationship_type:
                edge_dict["relationship_type"] = e.relationship_type
            if e.criticality:
                edge_dict["criticality"] = e.criticality
            edge_dict["is_blocking"] = e.is_blocking
            if e.extra_data:
                edge_dict.update(e.extra_data)
            result.append(edge_dict)
        return result

    @staticmethod
    def build_full_graph_response(
        pipeline: Pipeline,
        G: nx.DiGraph,
        statuses: Dict[str, str] = None,
    ) -> PipelineGraphResponse:
        nodes = GraphService.build_node_responses(pipeline, statuses)
        edges = GraphService.build_edge_responses(pipeline)
        summary = GraphEngine.get_graph_stats(G, statuses)
        layers = GraphService.get_layer_groups(pipeline)

        try:
            topo_order = list(nx.topological_sort(G))
        except nx.NetworkXUnfeasible:
            topo_order = []

        return PipelineGraphResponse(
            pipeline_id=pipeline.id,
            name=pipeline.name,
            nodes=nodes,
            edges=edges,
            topological_order=topo_order,
            summary=summary,
            layers=layers,
        )
