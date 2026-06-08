import pytest
from app.graph.parser import PipelineParser
from tests.conftest import SIMPLE_PIPELINE, RICH_PIPELINE, CYCLIC_PIPELINE
import json


def _parse(data: dict) -> "PipelineConfigInput":
    return PipelineParser.parse_file(json.dumps(data), "test.json")


def test_simple_pipeline_parses():
    config = _parse(SIMPLE_PIPELINE)
    assert config.name == "Test Pipeline"
    assert len(config.nodes) == 3
    assert len(config.edges) == 2


def test_rich_pipeline_parses():
    config = _parse(RICH_PIPELINE)
    assert config.domain == "finance"
    assert config.environment == "production"
    src = next(n for n in config.nodes if n.id == "src1")
    assert src.is_business_critical is True
    assert src.get_name == "Sales Source"   # label field
    assert src.sla == "06:00"
    assert src.quality_score == 0.98        # stored in metadata dict


def test_edge_normalisation_source_target():
    """source/target format should be accepted and normalised."""
    config = _parse(SIMPLE_PIPELINE)
    assert config.edges[0].get_source == "A"
    assert config.edges[0].get_target == "B"


def test_edge_normalisation_from_to():
    """from/to format should be accepted."""
    config = _parse(RICH_PIPELINE)
    assert config.edges[0].get_source == "src1"
    assert config.edges[0].get_target == "stg1"


def test_node_name_fallback():
    """node with no label or name should fall back to id."""
    data = {
        "name": "P",
        "nodes": [{"id": "orphan", "type": "source"}],
        "edges": [],
    }
    config = _parse(data)
    assert config.nodes[0].get_name == "orphan"


def test_yaml_parse():
    import yaml as pyyaml
    from app.graph.parser import PipelineParser
    yaml_str = pyyaml.dump({
        "name": "YAML Pipeline",
        "nodes": [{"id": "X", "type": "source"}],
        "edges": [],
    })
    config = PipelineParser.parse_file(yaml_str, "test.yaml")
    assert config.name == "YAML Pipeline"


def test_missing_name_defaults():
    data = {"nodes": [{"id": "A", "type": "source"}], "edges": []}
    config = _parse(data)
    assert config.name == "Unnamed Pipeline"


def test_unsupported_format_raises():
    from fastapi import HTTPException
    with pytest.raises(HTTPException) as exc:
        PipelineParser.parse_file("{}", "test.txt")
    assert exc.value.status_code == 400
