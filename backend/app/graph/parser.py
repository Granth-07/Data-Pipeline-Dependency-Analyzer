import json
import yaml
from fastapi import HTTPException
from app.schemas.pipeline import PipelineConfigInput
from pydantic import ValidationError

class PipelineParser:
    @staticmethod
    def parse_file(content: str, filename: str) -> PipelineConfigInput:
        try:
            if filename.endswith(".json"):
                data = json.loads(content)
            elif filename.endswith(".yml") or filename.endswith(".yaml"):
                data = yaml.safe_load(content)
            else:
                raise HTTPException(status_code=400, detail="Unsupported file format. Please upload JSON or YAML.")
            
            return PipelineConfigInput(**data)
        except json.JSONDecodeError as e:
            raise HTTPException(status_code=400, detail=f"Invalid JSON format: {str(e)}")
        except yaml.YAMLError as e:
            raise HTTPException(status_code=400, detail=f"Invalid YAML format: {str(e)}")
        except ValidationError as e:
            raise HTTPException(status_code=400, detail=f"Invalid pipeline configuration: {str(e)}")
