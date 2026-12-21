from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from backend.database import get_connection
from backend.routes.auth import current_user

router = APIRouter(prefix="/api/plans", tags=["Plans"])

PLANS = {
    "starter": {"price_gbp": 15, "websites": 3},
    "plus": {"price_gbp": 20, "websites": 7},
    "pro": {"price_gbp": 25, "websites": 12},
}
# Covers 100% of any plan, never expires, unlimited uses.
COUPON = "God's-child-of-2013"

def initialize_plans():
    with get_connection() as db:
        columns = [row["name"] for row in db.execute("PRAGMA table_info(packages)")]
        if "owner_id" not in columns:
            db.execute("ALTER TABLE packages ADD COLUMN owner_id TEXT")

def websites_left(user_id):
    with get_connection() as db:
        return db.execute(
            "SELECT COALESCE(SUM(total_credits - used_credits), 0) FROM packages "
            "WHERE status = 'paid' AND owner_id = ?", (user_id,)
        ).fetchone()[0]

class Redeem(BaseModel):
    plan: str
    coupon: str = Field(default="", max_length=100)

@router.get("")
def list_plans(user=Depends(current_user)):
    return {"plans": PLANS, "websites_left": websites_left(user["id"])}

@router.post("/redeem")
def redeem(data: Redeem, user=Depends(current_user)):
    plan = PLANS.get(data.plan)
    if not plan:
        raise HTTPException(404, "That plan does not exist.")
    # Phones often type a curly apostrophe.
    typed = data.coupon.strip().replace("\u2019", "'")
    if not typed:
        raise HTTPException(402, "Card payments aren't connected yet. Enter a coupon.")
    if typed.casefold() != COUPON.casefold():
        raise HTTPException(400, "That coupon is not valid.")
    with get_connection() as db:
        db.execute(
            "INSERT INTO packages (id, status, amount_gbp, total_credits, created_at, owner_id) "
            "VALUES (?, 'paid', 0, ?, ?, ?)",
            (str(uuid4()), plan["websites"], datetime.now(timezone.utc).isoformat(), user["id"]),
        )
    return {"paid_gbp": 0, "websites_left": websites_left(user["id"])}
