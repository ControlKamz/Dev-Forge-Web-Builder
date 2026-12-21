from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field

from backend.database import get_connection
from backend.ownership import owned_project
from backend.routes.auth import current_user

router = APIRouter(prefix="/api/projects", tags=["Projects"])

class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=1000)

class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=1000)
    html: str | None = Field(default=None, max_length=2_000_000)
    css: str | None = Field(default=None, max_length=2_000_000)
    javascript: str | None = Field(default=None, max_length=2_000_000)

def timestamp():
    return datetime.now(timezone.utc).isoformat()

def project_dict(row):
    return dict(row)

@router.get("")
def list_projects(user=Depends(current_user)):
    with get_connection() as db:
        # Projects made before accounts existed go to the first account.
        db.execute(
            "UPDATE projects SET owner_id = ? WHERE owner_id IS NULL AND ? = "
            "(SELECT id FROM users ORDER BY created_at, id LIMIT 1)",
            (user["id"], user["id"]),
        )
        rows = db.execute("""
            SELECT id, name, description, created_at, updated_at
            FROM projects
            WHERE owner_id = ?
            ORDER BY updated_at DESC
        """, (user["id"],)).fetchall()

    return {"projects": [project_dict(row) for row in rows]}

@router.post("", status_code=201)
def create_project(project: ProjectCreate, user=Depends(current_user)):
    project_id = str(uuid4())
    now = timestamp()

    default_html = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>My Website</title>
</head>
<body>
<h1>Welcome to my website</h1>
<p>Created with DEV FORGE.</p>
</body>
</html>"""

    with get_connection() as db:
        db.execute("""
            INSERT INTO projects
            (id, name, description, html, css, javascript,
             created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            project_id,
            project.name.strip(),
            project.description,
            default_html,
            "body { font-family: Arial, sans-serif; padding: 40px; }",
            "",
            now,
            now
        ))

        db.execute(
            "UPDATE projects SET owner_id = ? WHERE id = ?",
            (user["id"], project_id),
        )

        row = db.execute(
            "SELECT * FROM projects WHERE id = ?",
            (project_id,)
        ).fetchone()

    return project_dict(row)

@router.get("/{project_id}", dependencies=[Depends(owned_project)])
def get_project(project_id: str):
    with get_connection() as db:
        row = db.execute(
            "SELECT * FROM projects WHERE id = ?",
            (project_id,)
        ).fetchone()

    if row is None:
        raise HTTPException(404, "Project not found")

    return project_dict(row)

@router.put("/{project_id}", dependencies=[Depends(owned_project)])
def update_project(project_id: str, update: ProjectUpdate):
    changes = update.model_dump(exclude_unset=True)

    if not changes:
        raise HTTPException(400, "No changes supplied")

    for key, value in changes.items():
        if value is None:
            raise HTTPException(422, f"{key} cannot be null")

    changes["updated_at"] = timestamp()

    with get_connection() as db:
        exists = db.execute(
            "SELECT id FROM projects WHERE id = ?",
            (project_id,)
        ).fetchone()

        if exists is None:
            raise HTTPException(404, "Project not found")

        columns = ", ".join(f"{key} = ?" for key in changes)
        values = list(changes.values()) + [project_id]

        db.execute(
            f"UPDATE projects SET {columns} WHERE id = ?",
            values
        )

        row = db.execute(
            "SELECT * FROM projects WHERE id = ?",
            (project_id,)
        ).fetchone()

    return project_dict(row)

@router.delete("/{project_id}", dependencies=[Depends(owned_project)], status_code=204)
def delete_project(project_id: str):
    with get_connection() as db:
        cursor = db.execute(
            "DELETE FROM projects WHERE id = ?",
            (project_id,)
        )

        if cursor.rowcount == 0:
            raise HTTPException(404, "Project not found")

    return Response(status_code=204)
