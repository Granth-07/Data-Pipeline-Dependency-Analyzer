import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.models.pipeline import Base
from app.db.session import get_db

# Use in-memory SQLite for all tests
TEST_DB_URL = "sqlite:///./test_pipeline.db"
engine = create_engine(TEST_DB_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture(scope="session", autouse=True)
def setup_db():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def db():
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(db):
    def override_get_db():
        try:
            yield db
        finally:
            pass
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


SIMPLE_PIPELINE = {
    "name": "Test Pipeline",
    "nodes": [
        {"id": "A", "type": "source", "name": "Node A"},
        {"id": "B", "type": "staging", "name": "Node B"},
        {"id": "C", "type": "dashboard", "name": "Node C"},
    ],
    "edges": [
        {"source": "A", "target": "B"},
        {"source": "B", "target": "C"},
    ],
}

RICH_PIPELINE = {
    "name": "Rich Pipeline",
    "domain": "finance",
    "environment": "production",
    "nodes": [
        {
            "id": "src1", "label": "Sales Source", "type": "source",
            "owner": "data-eng", "team": "platform", "layer": "ingestion",
            "sla": "06:00", "is_business_critical": True,
            "quality_score": 0.98,
        },
        {
            "id": "stg1", "name": "Staging Node", "type": "staging",
            "owner": "analytics", "priority": "high",
        },
        {"id": "dash1", "type": "dashboard", "name": "Dashboard"},
    ],
    "edges": [
        {"from": "src1", "to": "stg1"},
        {"from": "stg1", "to": "dash1", "relationship_type": "transform", "is_blocking": True},
    ],
}

CYCLIC_PIPELINE = {
    "name": "Cyclic",
    "nodes": [
        {"id": "A", "type": "source"},
        {"id": "B", "type": "staging"},
    ],
    "edges": [
        {"source": "A", "target": "B"},
        {"source": "B", "target": "A"},
    ],
}
