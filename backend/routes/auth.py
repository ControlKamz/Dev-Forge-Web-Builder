import hashlib
import os
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, EmailStr, Field

from backend.database import DATABASE_PATH, get_connection

router = APIRouter(prefix="/api/auth", tags=["Accounts"])
hasher = PasswordHasher()
bearer = HTTPBearer(auto_error=False)

def secret_key():
    if os.getenv("DEVFORGE_SECRET"):
        return os.environ["DEVFORGE_SECRET"]
    path = DATABASE_PATH.parent / "jwt_secret"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(secrets.token_hex(32))
    return path.read_text().strip()

def initialize_auth():
    with get_connection() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)

class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

def password_version(user_id):
    with get_connection() as db:
        row = db.execute("SELECT password_hash FROM users WHERE id = ?", (user_id,)).fetchone()
    return hashlib.sha256(row["password_hash"].encode()).hexdigest()[:16] if row else ""

def make_token(user_id):
    expires = datetime.now(timezone.utc) + timedelta(days=7)
    return jwt.encode({"sub": user_id, "pv": password_version(user_id), "exp": expires}, secret_key(), algorithm="HS256")

@router.post("/register", status_code=201)
def register(data: Credentials):
    user_id = str(uuid4())
    try:
        with get_connection() as db:
            db.execute(
                "INSERT INTO users VALUES (?, ?, ?, ?)",
                (user_id, data.email.lower(), hasher.hash(data.password),
                 datetime.now(timezone.utc).isoformat()),
            )
    except sqlite3.IntegrityError:
        raise HTTPException(409, "That email is already registered.")
    return {"token": make_token(user_id)}

@router.post("/login")
def login(data: Credentials):
    with get_connection() as db:
        user = db.execute(
            "SELECT * FROM users WHERE email = ?", (data.email.lower(),)
        ).fetchone()
    try:
        if not user:
            raise VerificationError()
        hasher.verify(user["password_hash"], data.password)
    except (VerificationError, InvalidHashError):
        raise HTTPException(401, "Wrong email or password.")
    return {"token": make_token(user["id"])}

def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if not credentials:
        raise HTTPException(401, "Please log in.")
    try:
        claims = jwt.decode(credentials.credentials, secret_key(), algorithms=["HS256"])
        user_id, version = claims["sub"], claims["pv"]
    except (jwt.InvalidTokenError, KeyError):
        raise HTTPException(401, "Please log in again.")
    with get_connection() as db:
        user = db.execute("SELECT id, email FROM users WHERE id = ?", (user_id,)).fetchone()
    if not user or version != password_version(user_id):
        raise HTTPException(401, "Please log in again.")
    return dict(user)

@router.get("/me")
def me(user=Depends(current_user)):
    return user

class PasswordCheck(BaseModel):
    password: str = Field(max_length=128)

class PasswordChange(PasswordCheck):
    new_password: str = Field(min_length=8, max_length=128)

def require_password(user_id, password):
    with get_connection() as db:
        row = db.execute("SELECT password_hash FROM users WHERE id = ?", (user_id,)).fetchone()
    try:
        hasher.verify(row["password_hash"], password)
    except (VerificationError, InvalidHashError):
        raise HTTPException(400, "That password is wrong.")

@router.post("/check-password")
def check_password(data: PasswordCheck, user=Depends(current_user)):
    require_password(user["id"], data.password)
    return {"correct": True}

@router.post("/change-password")
def change_password(data: PasswordChange, user=Depends(current_user)):
    require_password(user["id"], data.password)
    with get_connection() as db:
        db.execute("UPDATE users SET password_hash = ? WHERE id = ?",
                   (hasher.hash(data.new_password), user["id"]))
    return {"token": make_token(user["id"])}
