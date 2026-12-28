"""
Saraang Music Club - Google-Only Authentication & Authorization.

Security guarantees:
- Google ID token signature, issuer, expiry, audience, and email_verified are verified
  server-side using google-auth (never trusts client-supplied email strings).
- Strict campus domain validation: exact 'rishihood.edu.in' or valid subdomains
  '*.rishihood.edu.in' only (rejects lookalikes, multiple '@', invalid labels).
- Signed HS256 JWT access tokens (short-lived) and rotating refresh tokens.
- No hardcoded secret fallback: production fails fast if JWT_SECRET_KEY or
  GOOGLE_CLIENT_IDS is missing.
- Redis token blocklist for immediate logout revocation and refresh rotation.
"""

import base64
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import time
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from pydantic import BaseModel, Field

from redis_client import get_redis_client

logger = logging.getLogger(__name__)

# Environment configuration
APP_ENV = os.getenv("APP_ENV", os.getenv("ENV", "development")).strip().lower()
IS_PRODUCTION = APP_ENV == "production"

_env_secret = os.getenv("JWT_SECRET_KEY", "").strip()
if not _env_secret:
    if IS_PRODUCTION:
        raise RuntimeError("JWT_SECRET_KEY environment variable must be set in production.")
    logger.warning(
        "JWT_SECRET_KEY is not set; using an ephemeral random secret for this dev process. "
        "Tokens will reset on restart."
    )
    _env_secret = secrets.token_urlsafe(48)

JWT_SECRET_KEY = _env_secret
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRY_SECONDS = int(os.getenv("JWT_EXPIRATION_SECONDS", "3600"))          # 1 hour
REFRESH_TOKEN_EXPIRY_SECONDS = int(os.getenv("JWT_REFRESH_EXPIRATION_SECONDS", "2592000"))  # 30 days

# Comma-separated OAuth 2.0 client IDs (Web, Android, iOS) allowed in Google ID token `aud`
def get_allowed_google_client_ids() -> List[str]:
    raw = os.getenv("GOOGLE_CLIENT_IDS", os.getenv("GOOGLE_CLIENT_ID", "")).strip()
    return [cid.strip() for cid in raw.split(",") if cid.strip()]


# RFC-safe hostname label validation
_DOMAIN_LABEL_RE = re.compile(
    r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$"
)
_BASE_UNIVERSITY_DOMAIN = "rishihood.edu.in"
_VALID_GOOGLE_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}


# -----------------------------------------------------------------------------
# Domain & Google ID Token Verification
# -----------------------------------------------------------------------------

def is_rishihood_domain(domain: str) -> bool:
    """Allows exactly 'rishihood.edu.in' or valid subdomains '*.rishihood.edu.in'."""
    if not domain or not isinstance(domain, str):
        return False
    clean = domain.strip().lower().rstrip(".")
    if not _DOMAIN_LABEL_RE.match(clean):
        return False
    return clean == _BASE_UNIVERSITY_DOMAIN or clean.endswith(f".{_BASE_UNIVERSITY_DOMAIN}")


def is_rishihood_email(email: str) -> bool:
    """
    Strictly validates a Rishihood University email address:
    - Exactly one '@' character
    - Non-empty local part without whitespace
    - Domain is exactly 'rishihood.edu.in' or a valid subdomain '*.rishihood.edu.in'
    """
    if not email or not isinstance(email, str):
        return False
    clean = email.strip().lower()
    if any(ch.isspace() for ch in clean):
        return False
    parts = clean.split("@")
    if len(parts) != 2:
        return False
    local, domain = parts
    if not local or len(local) > 64 or local.startswith(".") or local.endswith(".") or ".." in local:
        return False
    return is_rishihood_domain(domain)


def verify_google_id_token(token: str) -> Dict[str, Any]:
    """
    Verifies a Google OAuth2 ID token server-side:
    - Cryptographic signature against Google's rotating public certificates
    - Issuer in accounts.google.com / https://accounts.google.com
    - Expiration (exp) checked by google-auth
    - Audience (aud) matches one of GOOGLE_CLIENT_IDS
    - email_verified is strictly True
    - Email (and `hd` claim if present) matches rishihood.edu.in or *.rishihood.edu.in
    """
    if not token or not isinstance(token, str):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Google ID token.",
        )

    allowed_client_ids = get_allowed_google_client_ids()
    if not allowed_client_ids:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Sign-In is not configured on the server (GOOGLE_CLIENT_IDS missing).",
        )

    try:
        claims = google_id_token.verify_oauth2_token(
            token,
            google_requests.Request(),
            audience=None,
        )
    except Exception as exc:
        logger.warning("Google ID token verification failed: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Google ID token.",
        ) from None

    if claims.get("iss") not in _VALID_GOOGLE_ISSUERS:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token issuer.",
        )

    if claims.get("aud") not in allowed_client_ids:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google ID token audience is not authorized for this app.",
        )

    if claims.get("email_verified") is not True:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your Google account email is not verified.",
        )

    email = (claims.get("email") or "").strip().lower()
    if not is_rishihood_email(email):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "message": "Only verified Rishihood University accounts (@rishihood.edu.in or @*.rishihood.edu.in) are permitted.",
                "domain_error": True,
            },
        )

    hd = claims.get("hd")
    if hd and not is_rishihood_domain(hd):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "message": "Google Workspace hosted domain does not belong to Rishihood University.",
                "domain_error": True,
            },
        )

    google_sub = claims.get("sub")
    if not google_sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google ID token is missing subject identifier.",
        )

    return {
        "google_sub": str(google_sub),
        "email": email,
        "name": (claims.get("name") or email.split("@", 1)[0]).strip()[:100],
        "avatar_url": claims.get("picture"),
        "hd": hd,
    }


# -----------------------------------------------------------------------------
# JWT Helpers (RFC 7519 HS256 - Zero extra dependencies)
# -----------------------------------------------------------------------------

def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("utf-8")


def _b64url_decode(value: str) -> bytes:
    rem = len(value) % 4
    if rem:
        value += "=" * (4 - rem)
    return base64.urlsafe_b64decode(value.encode("utf-8"))


def _create_token(
    user_id: int,
    email: str,
    role: str,
    token_type: str,
    expires_in_seconds: int,
) -> str:
    now = int(time.time())
    header = {"alg": JWT_ALGORITHM, "typ": "JWT"}
    payload = {
        "sub": str(user_id),
        "email": email.lower().strip(),
        "role": role,
        "token_type": token_type,
        "iat": now,
        "exp": now + expires_in_seconds,
        "jti": secrets.token_hex(16),
    }
    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("utf-8")
    sig = hmac.new(JWT_SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


def create_access_token(
    user_id: int,
    email: str,
    role: str = "member",
    expires_in_seconds: int = ACCESS_TOKEN_EXPIRY_SECONDS,
) -> str:
    return _create_token(user_id, email, role, "access", expires_in_seconds)


def create_refresh_token(
    user_id: int,
    email: str,
    role: str = "member",
    expires_in_seconds: int = REFRESH_TOKEN_EXPIRY_SECONDS,
) -> str:
    return _create_token(user_id, email, role, "refresh", expires_in_seconds)


def decode_token(token: str, expected_type: str = "access") -> Dict[str, Any]:
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    header_b64, payload_b64, sig_b64 = parts
    try:
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token header.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if header.get("alg") != JWT_ALGORITHM:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unsupported token algorithm.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    signing_input = f"{header_b64}.{payload_b64}".encode("utf-8")
    expected_sig = hmac.new(JWT_SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
    try:
        provided_sig = _b64url_decode(sig_b64)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token signature.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not hmac.compare_digest(provided_sig, expected_sig):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token signature.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unable to parse token payload.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    exp = payload.get("exp")
    if not isinstance(exp, (int, float)) or int(time.time()) > int(exp):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if payload.get("token_type") != expected_type:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid token type; expected '{expected_type}'.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not payload.get("sub") or not payload.get("jti"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token missing required claims.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return payload


def decode_access_token(token: str) -> Dict[str, Any]:
    return decode_token(token, expected_type="access")


async def _is_jti_revoked(jti: str) -> bool:
    redis = await get_redis_client()
    if not redis:
        return False
    return bool(await redis.get(f"auth:blacklist:{jti}"))


async def _revoke_payload(payload: Dict[str, Any]) -> None:
    redis = await get_redis_client()
    jti = payload.get("jti")
    exp = payload.get("exp", 0)
    if redis and jti:
        ttl = max(int(exp - time.time()), 60)
        await redis.set(f"auth:blacklist:{jti}", "1", ex=ttl)


async def revoke_all_user_sessions(user_id: int) -> None:
    """Immediately invalidates all existing access and refresh tokens for a user."""
    redis = await get_redis_client()
    if redis:
        now_ts = int(time.time())
        await redis.set(
            f"auth:revoked_before:{user_id}",
            str(now_ts),
            ex=REFRESH_TOKEN_EXPIRY_SECONDS + 300,
        )


async def _is_token_issued_before_revocation(user_id: int, iat: Any) -> bool:
    redis = await get_redis_client()
    if not redis:
        return False
    raw = await redis.get(f"auth:revoked_before:{user_id}")
    if not raw:
        return False
    try:
        revoked_before = int(raw)
        issued_at = int(iat or 0)
        return issued_at < revoked_before
    except (TypeError, ValueError):
        return False


def make_rate_limiter(scope: str, limit: int, window_seconds: int):
    """Redis-backed fixed-window rate limiter dependency (fails open if Redis is down)."""
    from fastapi import Request

    async def _limit(request: Request) -> None:
        redis = await get_redis_client()
        if not redis:
            return
        client_ip = request.client.host if request.client else "unknown"
        bucket = int(time.time() // window_seconds)
        key = f"rl:{scope}:{client_ip}:{bucket}"
        try:
            count = await redis.incr(key)
            if count == 1:
                await redis.expire(key, window_seconds + 5)
            if count > limit:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please slow down and try again shortly.",
                    headers={"Retry-After": str(window_seconds)},
                )
        except HTTPException:
            raise
        except Exception:
            return

    return _limit


# -----------------------------------------------------------------------------
# Pydantic Schemas
# -----------------------------------------------------------------------------

class GoogleAuthRequest(BaseModel):
    id_token: Optional[str] = None
    google_token: Optional[str] = None  # Alias kept for clearer client migration
    primary_instrument: Optional[str] = Field(None, max_length=100)
    fun_tags: Optional[List[str]] = Field(default=None, max_length=4)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., min_length=20)


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    phone_number: Optional[str] = Field(None, max_length=20)
    primary_instrument: Optional[str] = Field(None, min_length=1, max_length=100)
    fun_tags: Optional[List[str]] = Field(default=None, max_length=4)


# -----------------------------------------------------------------------------
# Authentication Router Factory
# -----------------------------------------------------------------------------

def create_auth_router(get_db_dep) -> APIRouter:
    router = APIRouter(prefix="/api/auth", tags=["Authentication"])

    def format_user_response(user_row: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "id": user_row["id"],
            "name": user_row["name"],
            "email": user_row["email"],
            "phone_number": user_row.get("phone_number"),
            "primary_instrument": user_row.get("primary_instrument") or "Electric Guitar",
            "fun_tags": user_row.get("fun_tags") or [],
            "role": user_row.get("role") or "member",
            "avatar_url": user_row.get("avatar_url"),
            "is_rishihood_verified": bool(user_row.get("email_verified_at")) and is_rishihood_email(user_row["email"]),
            "created_at": user_row["created_at"].isoformat() if user_row.get("created_at") else None,
        }

    async def get_current_user(
        authorization: Optional[str] = Header(None),
        conn=Depends(get_db_dep),
    ) -> Dict[str, Any]:
        if not authorization or not authorization.startswith("Bearer "):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing Bearer authentication token.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        token = authorization.split(" ", 1)[1].strip()
        payload = decode_access_token(token)
        if await _is_jti_revoked(payload["jti"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session has been signed out. Please sign in again.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        try:
            user_id = int(payload["sub"])
        except (ValueError, TypeError):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token subject.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if await _is_token_issued_before_revocation(user_id, payload.get("iat")):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session was revoked. Please sign in again.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        user = await conn.fetchrow(
            """
            SELECT id, name, email, phone_number, primary_instrument, fun_tags,
                   role, is_active, avatar_url, google_sub, email_verified_at, created_at
            FROM users WHERE id = $1
            """,
            user_id,
        )
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User account not found.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        if user["is_active"] is False:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account has been suspended. Contact Saraang Club leads.",
            )
        return dict(user)

    async def get_optional_current_user(
        authorization: Optional[str] = Header(None),
        conn=Depends(get_db_dep),
    ) -> Optional[Dict[str, Any]]:
        if not authorization or not authorization.startswith("Bearer "):
            return None
        try:
            return await get_current_user(authorization=authorization, conn=conn)
        except HTTPException:
            return None

    async def require_admin(
        current_user: Dict[str, Any] = Depends(get_current_user),
    ) -> Dict[str, Any]:
        if (current_user.get("role") or "member") not in {"admin", "lead"}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Admin or club lead privileges required.",
            )
        return current_user

    async def require_super_admin(
        current_user: Dict[str, Any] = Depends(get_current_user),
    ) -> Dict[str, Any]:
        if (current_user.get("role") or "member") != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Admin privileges required.",
            )
        return current_user

    router.get_current_user = get_current_user
    router.get_optional_current_user = get_optional_current_user
    router.require_admin = require_admin
    router.require_super_admin = require_super_admin

    @router.post(
        "/google",
        summary="Sign in with verified Google ID token (Rishihood only)",
        dependencies=[Depends(make_rate_limiter("auth_google", 20, 60))],
    )
    async def login_with_google(req: GoogleAuthRequest, conn=Depends(get_db_dep)):
        raw_token = (req.id_token or req.google_token or "").strip()
        if not raw_token:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Google ID token ('id_token') is required.",
            )

        claims = verify_google_id_token(raw_token)
        clean_email = claims["email"]
        google_sub = claims["google_sub"]

        # Look up by google_sub first, then case-insensitive email for pre-existing members
        existing = await conn.fetchrow(
            """
            SELECT id, name, email, phone_number, primary_instrument, fun_tags,
                   role, is_active, avatar_url, google_sub, email_verified_at, created_at
            FROM users
            WHERE google_sub = $1 OR lower(email) = $2
            ORDER BY (google_sub = $1) DESC
            LIMIT 1
            """,
            google_sub,
            clean_email,
        )

        if existing:
            if existing["is_active"] is False:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Your account has been suspended. Contact Saraang Club leads.",
                )
            # Guard against subject mismatch if another Google account tries to bind the same email
            if existing["google_sub"] and existing["google_sub"] != google_sub:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="This university email is already linked to a different Google account.",
                )

            user_row = await conn.fetchrow(
                """
                UPDATE users
                SET google_sub = $1,
                    avatar_url = COALESCE($2, avatar_url),
                    email_verified_at = COALESCE(email_verified_at, now()),
                    last_login_at = now()
                WHERE id = $3
                RETURNING id, name, email, phone_number, primary_instrument, fun_tags,
                          role, avatar_url, google_sub, email_verified_at, created_at
                """,
                google_sub,
                claims["avatar_url"],
                existing["id"],
            )
            message = "Signed in with Google."
        else:
            user_row = await conn.fetchrow(
                """
                INSERT INTO users (
                    name, email, primary_instrument, fun_tags,
                    google_sub, avatar_url, role, email_verified_at, last_login_at
                )
                VALUES ($1, $2, $3, $4, $5, $6, 'member', now(), now())
                RETURNING id, name, email, phone_number, primary_instrument, fun_tags,
                          role, avatar_url, google_sub, email_verified_at, created_at
                """,
                claims["name"],
                clean_email,
                (req.primary_instrument or "Electric Guitar").strip()[:100],
                req.fun_tags if req.fun_tags is not None else [],
                google_sub,
                claims["avatar_url"],
            )
            message = "Welcome to Saraang Practice Hub!"

        role = user_row["role"] or "member"
        access_token = create_access_token(user_row["id"], user_row["email"], role)
        refresh_token = create_refresh_token(user_row["id"], user_row["email"], role)

        return {
            "status": "success",
            "message": message,
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer",
            "expires_in": ACCESS_TOKEN_EXPIRY_SECONDS,
            "user": format_user_response(dict(user_row)),
        }

    @router.get("/me", summary="Get authenticated member profile")
    async def get_me(current_user: Dict[str, Any] = Depends(get_current_user)):
        return {"status": "success", "user": format_user_response(current_user)}

    @router.patch("/me", summary="Update authenticated member preferences")
    async def update_me(
        body: ProfileUpdateRequest,
        current_user: Dict[str, Any] = Depends(get_current_user),
        conn=Depends(get_db_dep),
    ):
        updated = await conn.fetchrow(
            """
            UPDATE users
            SET name = COALESCE($1, name),
                phone_number = COALESCE($2, phone_number),
                primary_instrument = COALESCE($3, primary_instrument),
                fun_tags = COALESCE($4, fun_tags)
            WHERE id = $5
            RETURNING id, name, email, phone_number, primary_instrument, fun_tags,
                      role, avatar_url, google_sub, email_verified_at, created_at
            """,
            body.name.strip() if body.name is not None else None,
            body.phone_number.strip() if body.phone_number is not None else None,
            body.primary_instrument.strip() if body.primary_instrument is not None else None,
            body.fun_tags,
            current_user["id"],
        )
        return {"status": "success", "user": format_user_response(dict(updated))}

    @router.post("/refresh", summary="Rotate refresh token and issue new access token")
    async def refresh_session(body: RefreshRequest, conn=Depends(get_db_dep)):
        payload = decode_token(body.refresh_token, expected_type="refresh")
        if await _is_jti_revoked(payload["jti"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Refresh token has already been used or revoked.",
            )

        user_id = int(payload["sub"])
        if await _is_token_issued_before_revocation(user_id, payload.get("iat")):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session was revoked. Please sign in again.",
            )
        user = await conn.fetchrow(
            "SELECT id, email, role, is_active FROM users WHERE id = $1",
            user_id,
        )
        if not user:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account not found.")
        if user["is_active"] is False:
            await _revoke_payload(payload)
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account has been suspended. Contact Saraang Club leads.",
            )

        await _revoke_payload(payload)
        role = user["role"] or "member"
        return {
            "status": "success",
            "access_token": create_access_token(user["id"], user["email"], role),
            "refresh_token": create_refresh_token(user["id"], user["email"], role),
            "token_type": "bearer",
            "expires_in": ACCESS_TOKEN_EXPIRY_SECONDS,
        }

    @router.post("/logout", summary="Revoke access token and optional refresh token")
    async def logout(
        body: Optional[LogoutRequest] = None,
        authorization: Optional[str] = Header(None),
        current_user: Dict[str, Any] = Depends(get_current_user),
    ):
        if authorization and authorization.startswith("Bearer "):
            raw = authorization.split(" ", 1)[1].strip()
            await _revoke_payload(decode_access_token(raw))

        if body and body.refresh_token:
            try:
                await _revoke_payload(decode_token(body.refresh_token, expected_type="refresh"))
            except HTTPException:
                pass

        return {"status": "success", "message": "Signed out successfully."}

    return router
