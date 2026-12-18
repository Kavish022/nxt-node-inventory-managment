from datetime import datetime
from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.user import RefreshToken, Role, RolePermission, User


class AuthRepository:
    @staticmethod
    async def find_by_email(db: AsyncSession, email: str) -> User | None:
        stmt = (
            select(User)
            .options(selectinload(User.role).selectinload(Role.permissions).selectinload(RolePermission.permission))
            .where(User.email == email.lower().strip())
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    @staticmethod
    async def find_by_id_with_role(db: AsyncSession, user_id: int) -> User | None:
        stmt = (
            select(User)
            .options(selectinload(User.role).selectinload(Role.permissions).selectinload(RolePermission.permission))
            .where(User.id == user_id)
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    @staticmethod
    async def find_role_by_name(db: AsyncSession, name: str) -> Role | None:
        res = await db.execute(select(Role).where(Role.name == name))
        return res.scalar_one_or_none()

    @staticmethod
    async def create_user(
        db: AsyncSession,
        *,
        email: str,
        name: str,
        password_hash: str,
        role_id: int,
    ) -> User:
        user = User(
            email=email.lower().strip(),
            name=name.strip(),
            passwordHash=password_hash,
            roleId=role_id,
            accountStatus="ACTIVE",
        )
        db.add(user)
        await db.commit()
        return (await AuthRepository.find_by_id_with_role(db, user.id))  # type: ignore

    @staticmethod
    async def update_last_login(db: AsyncSession, user_id: int) -> None:
        await db.execute(update(User).where(User.id == user_id).values(lastLoginAt=datetime.utcnow()))
        await db.commit()

    @staticmethod
    async def update_password(db: AsyncSession, user_id: int, password_hash: str) -> None:
        await db.execute(update(User).where(User.id == user_id).values(passwordHash=password_hash))
        await db.commit()

    @staticmethod
    async def save_refresh_token(db: AsyncSession, user_id: int, token: str, expires_at: datetime) -> None:
        db.add(RefreshToken(userId=user_id, token=token, expiresAt=expires_at))
        await db.commit()

    @staticmethod
    async def find_refresh_token(db: AsyncSession, token: str) -> RefreshToken | None:
        res = await db.execute(select(RefreshToken).where(RefreshToken.token == token))
        return res.scalar_one_or_none()

    @staticmethod
    async def revoke_refresh_token(db: AsyncSession, token: str) -> None:
        await db.execute(delete(RefreshToken).where(RefreshToken.token == token))
        await db.commit()

    @staticmethod
    async def revoke_all_user_tokens(db: AsyncSession, user_id: int) -> None:
        await db.execute(delete(RefreshToken).where(RefreshToken.userId == user_id))
        await db.commit()
