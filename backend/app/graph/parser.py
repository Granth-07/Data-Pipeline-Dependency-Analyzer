import json
import yaml
from fastapi import HTTPException
from pydantic import ValidationError
from app.schemas.pipeline import PipelineConfigInput


class PipelineParser:

    @staticmethod
    def parse_file(content: str, filename: str) -> PipelineConfigInput:
        """
        Parse JSON or YAML pipeline config file.
        Supports both legacy simple format and rich enterprise format.
        All new fields are Optional so old files never break.
        """
        try:
            if filename.endswith(".json"):
                data = json.loads(content)
            elif filename.endswith((".yml", ".yaml")):
                data = yaml.safe_load(content)
            else:
                raise HTTPException(
                    status_code=400,
                    detail="Unsupported file format. Upload .json, .yaml, or .yml"
                )
            return PipelineParser._normalize_and_validate(data)
        except json.JSONDecodeError as e:
            raise HTTPException(status_code=400, detail=f"Invalid JSON: {e}")
        except yaml.YAMLError as e:
            raise HTTPException(status_code=400, detail=f"Invalid YAML: {e}")

    @staticmethod
    def _normalize_and_validate(data: dict) -> PipelineConfigInput:
        """
        Normalize the raw dict to handle both old and new schemas,
        then validate with Pydantic.
        """
        # Ensure top-level keys exist
        if "nodes" not in data:
            raise HTTPException(status_code=400, detail="Pipeline config missing 'nodes' field")
        if "edges" not in data:
            raise HTTPException(status_code=400, detail="Pipeline config missing 'edges' field")
        if "name" not in data:
            data["name"] = "Unnamed Pipeline"

        # Normalize edges: support both {source,target} and {from,to}
        normalized_edges = []
        for e in data.get("edges", []):
            normalized_edges.append(PipelineParser._normalize_edge(e))
        data["edges"] = normalized_edges

        # Normalize nodes: ensure type is present, fill display name
        normalized_nodes = []
        for n in data.get("nodes", []):
            normalized_nodes.append(PipelineParser._normalize_node(n))
        data["nodes"] = normalized_nodes

        try:
            return PipelineConfigInput(**data)
        except ValidationError as e:
            raise HTTPException(status_code=400, detail=f"Invalid pipeline config: {e}")

    @staticmethod
    def _normalize_node(node: dict) -> dict:
        """Ensure backward compat for node dicts."""
        node = dict(node)
        # If neither label nor name is set, use id
        if not node.get("label") and not node.get("name"):
            node["name"] = node.get("id", "unknown")
        return node

    @staticmethod
    def _normalize_edge(edge: dict) -> dict:
        """
        Normalize edge to always have both from/to AND source/target
        so the Pydantic model can pick whichever alias matches.
        """
        edge = dict(edge)
        # If using old source/target format, also set from/to
        if "source" in edge and "from" not in edge:
            edge["from"] = edge["source"]
        if "target" in edge and "to" not in edge:
            edge["to"] = edge["target"]
        return edge
