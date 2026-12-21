from fastapi import Depends, HTTPException

from backend.database import get_connection
from backend.routes.auth import current_user

def initialize_ownership():
    with get_connection() as db:
        columns = [row["name"] for row in db.execute("PRAGMA table_info(projects)")]
        if "owner_id" not in columns:
            db.execute("ALTER TABLE projects ADD COLUMN owner_id TEXT")

def owned_project(project_id: str, user=Depends(current_user)):
    with get_connection() as db:
        row = db.execute(
            "SELECT owner_id FROM projects WHERE id = ?", (project_id,)
        ).fetchone()
    if not row or row["owner_id"] != user["id"]:
        raise HTTPException(404, "Project not found")
