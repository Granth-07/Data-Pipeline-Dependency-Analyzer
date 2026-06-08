import pytest
import networkx as nx
from fastapi import HTTPException

from app.graph.engine import GraphEngine
from app.graph.parser import PipelineParser
import json
from tests.conftest import SIMPLE_PIPELINE, CYCLIC_PIPELINE


def _build(data: dict) -> nx.DiGraph:
    config = PipelineParser.parse_file(json.dumps(data), "test.json")
    return GraphEngine.build_graph(config)


def test_build_graph_nodes_and_edges():
    G = _build(SIMPLE_PIPELINE)
    assert set(G.nodes) == {"A", "B", "C"}
    assert ("A", "B") in G.edges
    assert ("B", "C") in G.edges


def test_validate_dag_valid():
    G = _build(SIMPLE_PIPELINE)
    assert GraphEngine.validate_dag(G) is True


def test_validate_dag_cycle_raises_422():
    config = PipelineParser.parse_file(json.dumps(CYCLIC_PIPELINE), "test.json")
    G = nx.DiGraph()
    for n in config.nodes:
        G.add_node(n.id)
    for e in config.edges:
        G.add_edge(e.get_source, e.get_target)
    with pytest.raises(HTTPException) as exc:
        GraphEngine.validate_dag(G)
    assert exc.value.status_code == 422


def test_get_downstream_bfs():
    G = _build(SIMPLE_PIPELINE)
    # A -> B -> C
    downstream = GraphEngine.get_downstream(G, "A")
    assert "B" in downstream
    assert "C" in downstream
    assert "A" not in downstream


def test_get_downstream_leaf_empty():
    G = _build(SIMPLE_PIPELINE)
    assert GraphEngine.get_downstream(G, "C") == []


def test_get_upstream_dfs():
    G = _build(SIMPLE_PIPELINE)
    upstream = GraphEngine.get_upstream(G, "C")
    assert "B" in upstream
    assert "A" in upstream
    assert "C" not in upstream


def test_get_upstream_root_empty():
    G = _build(SIMPLE_PIPELINE)
    assert GraphEngine.get_upstream(G, "A") == []


def test_root_nodes():
    G = _build(SIMPLE_PIPELINE)
    assert GraphEngine.get_root_nodes(G) == ["A"]


def test_leaf_nodes():
    G = _build(SIMPLE_PIPELINE)
    assert GraphEngine.get_leaf_nodes(G) == ["C"]


def test_critical_path():
    G = _build(SIMPLE_PIPELINE)
    path = GraphEngine.get_critical_path(G)
    assert path == ["A", "B", "C"]


def test_graph_stats():
    G = _build(SIMPLE_PIPELINE)
    stats = GraphEngine.get_graph_stats(G)
    assert stats.node_count == 3
    assert stats.edge_count == 2
    assert stats.root_nodes == ["A"]
    assert stats.leaf_nodes == ["C"]
    assert stats.max_depth == 2


def test_cascade_depth():
    G = _build(SIMPLE_PIPELINE)
    depth = GraphEngine.compute_cascade_depth(G, "A")
    assert depth == 2  # A->B->C = depth 2


def test_blast_radius_score_high_impact():
    G = _build(SIMPLE_PIPELINE)
    # A is root, all others are downstream
    downstream = GraphEngine.get_downstream(G, "A")
    upstream = GraphEngine.get_upstream(G, "A")
    score = GraphEngine.compute_blast_radius_score(G, "A", downstream, upstream)
    assert 0.0 <= score <= 1.0
    assert score > 0


def test_analyze_failure_is_root_source():
    G = _build(SIMPLE_PIPELINE)
    upstream, downstream, statuses, summary, is_root = GraphEngine.analyze_failure(G, "A")
    assert is_root is True
    assert "B" in downstream
    assert "C" in downstream
    assert statuses["A"] == "root_cause"
    assert statuses["B"] == "affected"
    assert statuses["C"] == "affected"


def test_analyze_failure_mid_node():
    G = _build(SIMPLE_PIPELINE)
    upstream, downstream, statuses, summary, is_root = GraphEngine.analyze_failure(G, "B")
    assert is_root is False
    assert "A" in upstream
    assert "C" in downstream
    assert statuses["B"] == "root_cause"


def test_analyze_failure_node_not_found():
    G = _build(SIMPLE_PIPELINE)
    with pytest.raises(HTTPException) as exc:
        GraphEngine.analyze_failure(G, "NONEXISTENT")
    assert exc.value.status_code == 404


def test_severity_scoring():
    assert GraphEngine.compute_severity(0.8, 6) == "critical"
    assert GraphEngine.compute_severity(0.5, 4) == "high"
    assert GraphEngine.compute_severity(0.3, 2) == "medium"
    assert GraphEngine.compute_severity(0.1, 0) == "low"
