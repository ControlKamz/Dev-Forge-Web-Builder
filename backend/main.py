from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.database import initialize_database
from backend.routes.projects import router as projects_router
from backend.routes.templates import router as templates_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    initialize_database()
    yield

app = FastAPI(
    title="DEV FORGE WEB BUILDER",
    description="Website creation, visual editing and code editing API.",
    version="0.1.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type"],
)

app.include_router(projects_router)
app.include_router(templates_router)

@app.get("/api/health", tags=["System"])
def health():
    return {
        "status": "operational",
        "application": "DEV FORGE WEB BUILDER",
        "version": app.version
    }

@app.get("/api", tags=["System"])
def api_info():
    return {
        "name": app.title,
        "version": app.version,
        "documentation": "/docs"
    }
