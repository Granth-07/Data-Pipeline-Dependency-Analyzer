from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.routes import router as api_router
from app.models.pipeline import Base
from app.db.session import engine


# Create tables if they don't exist
Base.metadata.create_all(bind=engine)

app = FastAPI(title="Data Pipeline Dependency Analyzer")

# Configure CORS
origins = [
    "http://localhost:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Health endpoint
@app.get("/health")
def health_check():
    return {"status": "ok"}

# Include routers
app.include_router(api_router, prefix="/api")