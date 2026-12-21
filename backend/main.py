from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend.database import initialize_database
from backend.ownership import initialize_ownership
from backend.routes.plans import router as plans_router, initialize_plans
from backend.routes.auth import router as auth_router, initialize_auth
from backend.routes.projects import router as projects_router
from backend.routes.templates import router as templates_router
from backend.routes.publishing import router as publishing_router, initialize_publishing

@asynccontextmanager
async def lifespan(app: FastAPI):
    initialize_database()
    initialize_publishing()
    initialize_auth()
    initialize_ownership()
    initialize_plans()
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
    allow_headers=["Content-Type", "Authorization"],
)

app.include_router(auth_router)
app.include_router(plans_router)
app.include_router(projects_router)
app.include_router(templates_router)
app.include_router(publishing_router)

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


# Serve the React production frontend from the same application and port.
FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"

if FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")
