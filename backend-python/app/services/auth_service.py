from datetime import datetime, timedelta, timezone
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError, UnauthorizedError
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_refresh_token,
    hash_password,
    verify_password,
)
from app.models.user import User
from app.repositories.auth_repository import AuthRepository
from app.schemas.auth import ChangePasswordInput, LoginInput, RegisterInput


def serialize_public_user(user: User) -> dict:
    perms = [rp.permission.key for rp in user.role.permissions]
    return {
        "id": user.id,
        "email": user.email,
        "name": user.name,
        "accountStatus": user.accountStatus,
        "role": user.role.name,
        "permissions": perms,
        "avatarUrl": user.avatarUrl,
        "phone": user.phone,
        "jobTitle": user.jobTitle,
        "department": user.department,
        "createdAt": user.createdAt.isoformat() if user.createdAt else None,
    }


class AuthService:
    @staticmethod
    async def register(db: AsyncSession, data: RegisterInput) -> dict:
        if not settings.ALLOW_PUBLIC_REGISTER:
            raise ForbiddenError("Public registration is disabled")

        existing = await AuthRepository.find_by_email(db, data.email)
        if existing:
            raise ConflictError("A user with this email already exists")

        role = await AuthRepository.find_role_by_name(db, "ADMIN") or await AuthRepository.find_role_by_name(
            db, "VIEWER"
        )
        if not role:
            raise RuntimeError("Default role is missing. Run database seeds.")

        user = await AuthRepository.create_user(
            db,
            email=data.email,
            name=data.name,
            password_hash=hash_password(data.password),
            role_id=role.id,
        )
        return await AuthService._issue_tokens(db, user)

    @staticmethod
    async def login(db: AsyncSession, data: LoginInput) -> dict:
        user = await AuthRepository.find_by_email(db, data.email)
        if not user or user.deletedAt is not None:
            raise UnauthorizedError("Invalid email or password")
        if user.accountStatus != "ACTIVE":
            raise ForbiddenError("Account is suspended or deactivated")
        if not verify_password(data.password, user.passwordHash):
            raise UnauthorizedError("Invalid email or password")

        await AuthRepository.update_last_login(db, user.id)
        return await AuthService._issue_tokens(db, user)

    @staticmethod
    async def refresh(db: AsyncSession, refresh_token: str) -> dict:
        if not refresh_token:
            raise UnauthorizedError("Refresh token missing")

        payload = decode_refresh_token(refresh_token)
        stored = await AuthRepository.find_refresh_token(db, refresh_token)
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        if not stored or stored.revoked or stored.expiresAt < now:
            raise UnauthorizedError("Refresh token is invalid or expired")

        user = await AuthRepository.find_by_id_with_role(db, int(payload["id"]))
        if not user or user.deletedAt is not None or user.accountStatus != "ACTIVE":
            raise UnauthorizedError("User account is unavailable")

        await AuthRepository.revoke_refresh_token(db, refresh_token)
        return await AuthService._issue_tokens(db, user)

    @staticmethod
    async def logout(db: AsyncSession, refresh_token: str | None) -> None:
        if refresh_token:
            await AuthRepository.revoke_refresh_token(db, refresh_token)

    @staticmethod
    async def get_current_user_profile(db: AsyncSession, user_id: int) -> dict:
        user = await AuthRepository.find_by_id_with_role(db, user_id)
        if not user or user.deletedAt is not None:
            raise NotFoundError("User not found")
        return serialize_public_user(user)

    @staticmethod
    async def change_password(db: AsyncSession, user_id: int, data: ChangePasswordInput) -> None:
        user = await AuthRepository.find_by_id_with_role(db, user_id)
        if not user:
            raise NotFoundError("User not found")
        if not verify_password(data.currentPassword, user.passwordHash):
            raise UnauthorizedError("Current password is incorrect")

        await AuthRepository.update_password(db, user_id, hash_password(data.newPassword))
        await AuthRepository.revoke_all_user_tokens(db, user_id)

    @staticmethod
    async def _issue_tokens(db: AsyncSession, user: User) -> dict:
        access = create_access_token(user.id, user.email)
        refresh = create_refresh_token(user.id, user.email)
        expires_at = (
            datetime.now(timezone.utc) + timedelta(days=settings.JWT_REFRESH_EXPIRES_DAYS)
        ).replace(tzinfo=None)
        await AuthRepository.save_refresh_token(db, user.id, refresh, expires_at)
        return {
            "user": serialize_public_user(user),
            "tokens": {"accessToken": access, "refreshToken": refresh},
        }
