"""FastAPI application entry point for PyBI Studio 3.0."""
from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.routers import charts, dashboard, data, insights, ml, quality, recipe, settings

ROOT_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"

app = FastAPI(
    title="PyBI Studio API",
    description="Self-Service Business Intelligence, Data Preparation, and Explainable ML Platform",
    version="3.0.0",
)

app.add_middleware(
    CORSMiddleware,
    # Only the Vite dev server needs cross-origin access; in production the SPA is
    # served from the same origin. A wildcard would let any website read your data.
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(settings.router)
app.include_router(data.router)
app.include_router(quality.router)
app.include_router(recipe.router)
app.include_router(charts.router)
app.include_router(dashboard.router)
app.include_router(insights.router)
app.include_router(ml.router)

# Serve built React bundle when present (single-command production mode on port 8000)
assets_dir = FRONTEND_DIST / "assets"
if assets_dir.exists():
    app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")


@app.get("/favicon.svg", include_in_schema=False)
def serve_favicon():
    icon = FRONTEND_DIST / "favicon.svg"
    if icon.exists():
        return FileResponse(str(icon), media_type="image/svg+xml")
    return FileResponse(str(ROOT_DIR / "frontend" / "public" / "favicon.svg"), media_type="image/svg+xml")


@app.get("/", include_in_schema=False)
def serve_frontend_root():
    index_file = FRONTEND_DIST / "index.html"
    if index_file.exists():
        return FileResponse(str(index_file), media_type="text/html")
    return {
        "app": "PyBI Studio 3.0 API",
        "docs": "/docs",
        "note": "Frontend dev server runs on http://localhost:3000 (or run `cd frontend && npm run build` to serve from port 8000).",
    }
