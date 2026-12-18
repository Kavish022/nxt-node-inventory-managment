from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import secrets
import bcrypt
import jwt
from fastapi import Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import ForbiddenError, UnauthorizedError

ACCESS_COOKIE = "access_token"
REFRESH_COOKIE = "refresh_token"
CSRF_COOKIE = "csrf_token"


@dataclass
class AuthUser:
    id: int
    email: str
    name: str
    accountStatus: str
    role: str
    permissions: list[str]
    avatarUrl: str | None = None
    createdAt: datetime | None = None


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=10)).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(user_id: int, email: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.JWT_EXPIRES_MINUTES)
    return jwt.encode(
        {"id": user_id, "email": email, "exp": expire},
        settings.JWT_SECRET,
        algorithm="HS256",
    )


def create_refresh_token(user_id: int, email: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(days=settings.JWT_REFRESH_EXPIRES_DAYS)
    return jwt.encode(
        {"id": user_id, "email": email, "exp": expire},
        settings.JWT_REFRESH_SECRET,
        algorithm="HS256",
    )


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid or expired access token") from exc


def decode_refresh_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.JWT_REFRESH_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid or expired refresh token") from exc


def set_auth_cookies(response: Response, access_token: str, refresh_token: str) -> None:
    is_prod = settings.NODE_ENV == "production"
    samesite = "none" if is_prod else "lax"
    common = {
        "httponly": True,
        "secure": is_prod,
        "samesite": samesite,
        "path": "/",
        **({"domain": settings.COOKIE_DOMAIN} if settings.COOKIE_DOMAIN else {}),
    }
    response.set_cookie(ACCESS_COOKIE, access_token, max_age=15 * 60, **common)
    response.set_cookie(REFRESH_COOKIE, refresh_token, max_age=7 * 24 * 60 * 60, **common)
    response.set_cookie(CSRF_COOKIE, secrets.token_hex(32), max_age=15 * 60, **common)


def clear_auth_cookies(response: Response) -> None:
    is_prod = settings.NODE_ENV == "production"
    samesite = "none" if is_prod else "lax"
    common = {
        "httponly": True,
        "secure": is_prod,
        "samesite": samesite,
        "path": "/",
        **({"domain": settings.COOKIE_DOMAIN} if settings.COOKIE_DOMAIN else {}),
    }
    for name in (ACCESS_COOKIE, REFRESH_COOKIE, CSRF_COOKIE):
        response.delete_cookie(name, **common)


def extract_access_token(request: Request) -> str | None:
    cookie_token = request.cookies.get(ACCESS_COOKIE)
    if cookie_token:
        return cookie_token
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        return auth_header[len("Bearer "):]
    return None


async def get_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AuthUser:
    from app.repositories.auth_repository import AuthRepository

    token = extract_access_token(request)
    if not token:
        raise UnauthorizedError("Authentication token missing")

    payload = decode_access_token(token)
    user = await AuthRepository.find_by_id_with_role(db, int(payload["id"]))
    if not user or user.deletedAt is not None:
        raise UnauthorizedError("User account is no longer available")
    if user.accountStatus != "ACTIVE":
        raise ForbiddenError("Your account has been suspended or deactivated")

    perms = [rp.permission.key for rp in user.role.permissions]
    return AuthUser(
        id=user.id,
        email=user.email,
        name=user.name,
        accountStatus=user.accountStatus,
        role=user.role.name,
        permissions=perms,
        avatarUrl=user.avatarUrl,
        createdAt=user.createdAt,
    )


def require_permission(*required: str):
    async def dependency(user: AuthUser = Depends(get_current_user)) -> AuthUser:
        if user.role == "SUPER_ADMIN":
            return user
        if not any(perm in user.permissions for perm in required):
            raise ForbiddenError("You do not have permission to perform this action")
        return user

    return dependency
