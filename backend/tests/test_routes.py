import pytest
import json
from fastapi.testclient import TestClient


# ── Upload Tests ───────────────────────────────────────────────────────────

def test_upload_simple_pipeline(client: TestClient):
    data = json.dumps({
        "name": "Test Simple",
        "nodes": [
            {"id": "A", "type": "source", "name": "A"},
            {"id": "B", "type": "staging", "name": "B"},
        ],
        "edges": [{"source": "A", "target": "B"}],
    }).encode()
    resp = client.post(
        "/api/pipeline/upload",
        files={"file": ("test.json", data, "application/json")},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert "pipeline_id" in body
    assert body["name"] == "Test Simple"
    assert body["node_count"] == 2
    assert body["edge_count"] == 1
    assert body["is_valid_dag"] is True
    return body["pipeline_id"]


def test_upload_cyclic_pipeline_returns_422(client: TestClient):
    data = json.dumps({
        "name": "Cyclic",
        "nodes": [{"id": "A", "type": "source"}, {"id": "B", "type": "staging"}],
        "edges": [{"source": "A", "target": "B"}, {"source": "B", "target": "A"}],
    }).encode()
    resp = client.post(
        "/api/pipeline/upload",
        files={"file": ("cycle.json", data, "application/json")},
    )
    assert resp.status_code == 422


def test_upload_rich_pipeline(client: TestClient):
    data = json.dumps({
        "name": "Rich",
        "domain": "finance",
        "nodes": [
            {"id": "src", "type": "source", "label": "Source", "is_business_critical": True, "owner": "eng"},
            {"id": "dst", "type": "dashboard", "name": "Dash"},
        ],
        "edges": [{"from": "src", "to": "dst"}],
    }).encode()
    resp = client.post(
        "/api/pipeline/upload",
        files={"file": ("rich.json", data, "application/json")},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["is_valid_dag"] is True
    assert body["summary"]["critical_node_count"] == 1


# ── Graph Tests ────────────────────────────────────────────────────────────

def _upload_and_get_id(client: TestClient, name="P") -> str:
    data = json.dumps({
        "name": name,
        "nodes": [
            {"id": "A", "type": "source", "name": "A"},
            {"id": "B", "type": "staging", "name": "B"},
            {"id": "C", "type": "dashboard", "name": "C"},
        ],
        "edges": [{"source": "A", "target": "B"}, {"source": "B", "target": "C"}],
    }).encode()
    resp = client.post(
        "/api/pipeline/upload",
        files={"file": ("p.json", data, "application/json")},
    )
    return resp.json()["pipeline_id"]


def test_get_graph_edges_use_from_to(client: TestClient):
    pid = _upload_and_get_id(client, "EdgeTest")
    resp = client.get(f"/api/pipeline/{pid}/graph")
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["edges"]) == 2
    first_edge = body["edges"][0]
    assert "from" in first_edge, "Edge must use 'from' key"
    assert "to" in first_edge, "Edge must use 'to' key"
    assert "source" in first_edge
    assert "target" in first_edge


def test_get_graph_returns_topological_order(client: TestClient):
    pid = _upload_and_get_id(client, "TopoTest")
    resp = client.get(f"/api/pipeline/{pid}/graph")
    body = resp.json()
    topo = body["topological_order"]
    assert topo.index("A") < topo.index("B") < topo.index("C")


def test_get_graph_nodes_have_required_fields(client: TestClient):
    pid = _upload_and_get_id(client, "NodeTest")
    resp = client.get(f"/api/pipeline/{pid}/graph")
    body = resp.json()
    node = body["nodes"][0]
    for field in ["id", "label", "type", "owner", "sla", "status"]:
        assert field in node, f"Missing field: {field}"


def test_get_graph_404(client: TestClient):
    resp = client.get("/api/pipeline/nonexistent/graph")
    assert resp.status_code == 404


# ── Analyze Tests ──────────────────────────────────────────────────────────

def test_analyze_root_node(client: TestClient):
    pid = _upload_and_get_id(client, "AnalyzeTest")
    resp = client.post(
        f"/api/pipeline/{pid}/analyze",
        json={"failed_node": "A"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["failed_node"] == "A"
    assert "B" in body["downstream"]
    assert "C" in body["downstream"]
    assert body["upstream"] == []
    assert body["is_root_source"] is True
    assert body["node_statuses"]["A"] == "root_cause"
    assert body["node_statuses"]["B"] == "affected"
    # Enterprise fields
    assert "blast_radius_score" in body
    assert "cascade_depth" in body
    assert "severity" in body
    assert "counts_by_type" in body


def test_analyze_accepts_node_id_field(client: TestClient):
    pid = _upload_and_get_id(client, "NodeIdTest")
    resp = client.post(
        f"/api/pipeline/{pid}/analyze",
        json={"node_id": "B"},
    )
    assert resp.status_code == 200
    assert resp.json()["failed_node"] == "B"


def test_analyze_missing_node_returns_404(client: TestClient):
    pid = _upload_and_get_id(client, "MissingNodeTest")
    resp = client.post(
        f"/api/pipeline/{pid}/analyze",
        json={"failed_node": "DOES_NOT_EXIST"},
    )
    assert resp.status_code == 404


# ── History Tests ──────────────────────────────────────────────────────────

def test_history_contract(client: TestClient):
    pid = _upload_and_get_id(client, "HistoryTest")
    client.post(f"/api/pipeline/{pid}/analyze", json={"failed_node": "A"})
    resp = client.get(f"/api/pipeline/{pid}/history")
    assert resp.status_code == 200
    events = resp.json()
    assert len(events) >= 1
    event = events[0]
    assert "event_id" in event
    assert "failed_node" in event
    assert "downstream_count" in event
    assert "timestamp" in event


# ── New Endpoints ──────────────────────────────────────────────────────────

def test_get_summary(client: TestClient):
    pid = _upload_and_get_id(client, "SummaryTest")
    resp = client.get(f"/api/pipeline/{pid}/summary")
    assert resp.status_code == 200
    body = resp.json()
    assert "critical_path" in body
    assert "summary" in body


def test_get_layers(client: TestClient):
    pid = _upload_and_get_id(client, "LayerTest")
    resp = client.get(f"/api/pipeline/{pid}/layers")
    assert resp.status_code == 200
    assert "layers" in resp.json()


def test_get_critical_path(client: TestClient):
    pid = _upload_and_get_id(client, "CritPathTest")
    resp = client.get(f"/api/pipeline/{pid}/critical-path")
    assert resp.status_code == 200
    body = resp.json()
    assert "critical_path" in body
    assert body["critical_path"] == ["A", "B", "C"]


def test_search_nodes(client: TestClient):
    pid = _upload_and_get_id(client, "SearchTest")
    resp = client.get(f"/api/pipeline/{pid}/search?q=A")
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["results"]) >= 1


def test_health_endpoint(client: TestClient):
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert "db" in body
