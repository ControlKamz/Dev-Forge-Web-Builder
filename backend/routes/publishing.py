import os
import secrets
import sqlite3
import hmac
import hashlib
from datetime import datetime, timezone
from uuid import uuid4

import dns.resolver

from fastapi import Depends, APIRouter, HTTPException, Header
from pydantic import BaseModel, Field

from backend.database import get_connection

from backend.ownership import owned_project

router = APIRouter(prefix="/api", tags=["Publishing"])

PACKAGE_PRICE_GBP = 10
PACKAGE_WEBSITE_LIMIT = 3

def now():
    return datetime.now(timezone.utc).isoformat()

def initialize_publishing():
    with get_connection() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS domains (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL,
                domain TEXT NOT NULL,
                token TEXT NOT NULL,
                verified INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY(project_id) REFERENCES projects(id)
                    ON DELETE CASCADE
            )
        """)

        db.execute("""
            CREATE TABLE IF NOT EXISTS packages (
                id TEXT PRIMARY KEY,
                status TEXT NOT NULL,
                amount_gbp INTEGER NOT NULL,
                total_credits INTEGER NOT NULL,
                used_credits INTEGER NOT NULL DEFAULT 0,
                payment_reference TEXT UNIQUE,
                created_at TEXT NOT NULL
            )
        """)

        db.execute("""
            CREATE TABLE IF NOT EXISTS publications (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL UNIQUE,
                domain TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY(project_id) REFERENCES projects(id)
                    ON DELETE CASCADE
            )
        """)

        db.execute("""
            CREATE INDEX IF NOT EXISTS idx_domains_project
            ON domains(project_id)
        """)

class DomainRequest(BaseModel):
    domain: str = Field(min_length=3, max_length=253)

class PaymentWebhook(BaseModel):
    event: str
    payment_reference: str
    amount_gbp: int
    status: str

def domain_exists(project_id):
    with get_connection() as db:
        return db.execute(
            "SELECT * FROM domains WHERE project_id = ? AND verified = 1",
            (project_id,)
        ).fetchone()

def available_credits():
    with get_connection() as db:
        result = db.execute("""
            SELECT COALESCE(SUM(total_credits-used_credits), 0)
            FROM packages WHERE status = 'paid'
        """).fetchone()
        return result[0]

@router.post("/domains/{project_id}/request", dependencies=[Depends(owned_project)])
def request_domain(project_id: str, request: DomainRequest):
    domain = request.domain.lower().strip().rstrip(".")

    if "://" in domain or "/" in domain or " " in domain:
        raise HTTPException(400, "Enter a domain name without a URL path.")

    with get_connection() as db:
        project = db.execute(
            "SELECT id FROM projects WHERE id = ?", (project_id,)
        ).fetchone()

        if not project:
            raise HTTPException(404, "Project not found")

        existing = db.execute(
            "SELECT id FROM domains WHERE project_id = ? AND domain = ?",
            (project_id, domain)
        ).fetchone()

        if existing:
            return {
                "domain": domain,
                "verification_record": "devforge-verification",
                "verification_token": existing["token"],
                "verified": False
            }

        token = secrets.token_urlsafe(32)

        db.execute("""
            INSERT INTO domains
            (id, project_id, domain, token, created_at)
            VALUES (?, ?, ?, ?, ?)
        """, (str(uuid4()), project_id, domain, token, now()))

    return {
        "domain": domain,
        "verification_type": "DNS TXT",
        "record_name": "_devforge." + domain,
        "record_value": "devforge-verification=" + token,
        "verified": False,
        "instructions": "Add this TXT record to your domain DNS settings."
    }

@router.post("/domains/{project_id}/verify", dependencies=[Depends(owned_project)])
def verify_domain(project_id: str):
    with get_connection() as db:
        record = db.execute("""
            SELECT * FROM domains
            WHERE project_id = ?
            ORDER BY created_at DESC LIMIT 1
        """, (project_id,)).fetchone()

        if not record:
            raise HTTPException(404, "No domain verification request found")

        if record["verified"]:
            return {"verified": True, "domain": record["domain"]}

        hostname = "_devforge." + record["domain"]
        expected = "devforge-verification=" + record["token"]

        try:
            answers = dns.resolver.resolve(hostname, "TXT")
            values = [
                b"".join(item.strings).decode("utf-8")
                for item in answers
            ]
        except Exception:
            raise HTTPException(
                400,
                "Verification record not found. Check DNS and try again."
            )

        if expected not in values:
            raise HTTPException(400, "Domain ownership verification failed")

        db.execute(
            "UPDATE domains SET verified = 1 WHERE id = ?",
            (record["id"],)
        )

    return {
        "verified": True,
        "domain": record["domain"],
        "message": "Domain control successfully verified."
    }

@router.get("/publishing/{project_id}/eligibility", dependencies=[Depends(owned_project)])
def publishing_eligibility(project_id: str):
    with get_connection() as db:
        project = db.execute(
            "SELECT id FROM projects WHERE id = ?", (project_id,)
        ).fetchone()

    if not project:
        raise HTTPException(404, "Project not found")

    domain = domain_exists(project_id)
    credits = available_credits()

    return {
        "can_publish": bool(domain and credits > 0),
        "domain_verified": bool(domain),
        "domain": domain["domain"] if domain else None,
        "package_credits_available": credits,
        "package_required": credits <= 0,
        "requirements": {
            "verified_domain": bool(domain),
            "paid_package_with_credit": credits > 0
        }
    }

@router.post("/publishing/{project_id}/publish", dependencies=[Depends(owned_project)])
def publish_project(project_id: str):
    with get_connection() as db:
        project = db.execute(
            "SELECT id FROM projects WHERE id = ?", (project_id,)
        ).fetchone()

        if not project:
            raise HTTPException(404, "Project not found")

        domain = db.execute("""
            SELECT * FROM domains
            WHERE project_id = ? AND verified = 1
            ORDER BY created_at DESC LIMIT 1
        """, (project_id,)).fetchone()

        if not domain:
            raise HTTPException(
                403, "Publishing blocked: verify your domain first."
            )

        existing = db.execute(
            "SELECT * FROM publications WHERE project_id = ?",
            (project_id,)
        ).fetchone()

        if existing:
            db.execute("""
                UPDATE publications SET domain = ?, status = 'ready'
                WHERE project_id = ?
            """, (domain["domain"], project_id))

            return {
                "status": "ready",
                "domain": domain["domain"],
                "message": "Publication record updated."
            }

        package = db.execute("""
            SELECT * FROM packages
            WHERE status = 'paid' AND used_credits < total_credits
            ORDER BY created_at ASC LIMIT 1
        """).fetchone()

        if not package:
            raise HTTPException(
                403, "Publishing blocked: purchase the £10 website package."
            )

        publication_id = str(uuid4())

        db.execute("""
            UPDATE packages SET used_credits = used_credits + 1
            WHERE id = ?
        """, (package["id"],))

        db.execute("""
            INSERT INTO publications
            (id, project_id, domain, status, created_at)
            VALUES (?, ?, ?, 'ready', ?)
        """, (publication_id, project_id, domain["domain"], now()))

    return {
        "status": "ready",
        "publication_id": publication_id,
        "domain": domain["domain"],
        "message": "Publishing eligibility passed. A hosting deployment provider must complete the actual deployment."
    }

@router.post("/billing/webhook")
def payment_webhook(
    payment: PaymentWebhook,
    x_devforge_signature: str = Header(default="")
):
    secret = os.getenv("PAYMENT_WEBHOOK_SECRET")

    if not secret:
        raise HTTPException(503, "Payment provider is not configured.")

    body = payment.model_dump_json().encode()
    expected = hmac.new(
        secret.encode(), body, hashlib.sha256
    ).hexdigest()

    if not hmac.compare_digest(expected, x_devforge_signature):
        raise HTTPException(401, "Invalid payment signature")

    if payment.event != "payment.succeeded":
        return {"received": True, "processed": False}

    if payment.status != "paid" or payment.amount_gbp != PACKAGE_PRICE_GBP:
        raise HTTPException(400, "Payment does not match the package.")

    with get_connection() as db:
        existing = db.execute(
            "SELECT id FROM packages WHERE payment_reference = ?",
            (payment.payment_reference,)
        ).fetchone()

        if existing:
            return {"received": True, "already_processed": True}

        db.execute("""
            INSERT INTO packages
            (id, status, amount_gbp, total_credits,
             payment_reference, created_at)
            VALUES (?, 'paid', 10, 3, ?, ?)
        """, (str(uuid4()), payment.payment_reference, now()))

    return {"received": True, "credits_added": 3}

@router.get("/billing/status")
def billing_status():
    return {
        "package_price_gbp": 10,
        "websites_per_package": 3,
        "available_credits": available_credits(),
        "payment_provider_configured": bool(
            os.getenv("PAYMENT_WEBHOOK_SECRET")
        )
    }
