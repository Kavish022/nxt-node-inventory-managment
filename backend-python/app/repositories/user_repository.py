from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.user import Role, User


class UserRepository:
    @staticmethod
    async def find_by_id(db: AsyncSession, user_id: int) -> User | None:
        stmt = (
            select(User)
            .options(selectinload(User.role))
            .where(User.id == user_id, User.deletedAt.is_(None))
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    @staticmethod
    async def update_profile(db: AsyncSession, user: User, **fields) -> User:
        for key, value in fields.items():
            setattr(user, key, value)
        await db.commit()
        await db.refresh(user)
        return (await UserRepository.find_by_id(db, user.id))  # type: ignore

    @staticmethod
    async def list_roles(db: AsyncSession, include_super_admin: bool) -> list[Role]:
        stmt = select(Role).order_by(Role.id.asc())
        if not include_super_admin:
            stmt = stmt.where(Role.name != "SUPER_ADMIN")
        res = await db.execute(stmt)
        return list(res.scalars().all())

    @staticmethod
    async def find_role_by_id(db: AsyncSession, role_id: int) -> Role | None:
        res = await db.execute(select(Role).where(Role.id == role_id))
        return res.scalar_one_or_none()

    @staticmethod
    async def find_many_paginated(
        db: AsyncSession,
        page: int,
        limit: int,
        search: str | None = None,
    ) -> tuple[list[User], int]:
        filters = [User.deletedAt.is_(None)]
        if search:
            like = f"%{search}%"
            filters.append(or_(User.name.ilike(like), User.email.ilike(like)))

        stmt = (
            select(User)
            .options(selectinload(User.role))
            .where(*filters)
            .order_by(User.createdAt.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
        count_stmt = select(func.count(User.id)).where(*filters)
        items = list((await db.execute(stmt)).scalars().all())
        total = int((await db.execute(count_stmt)).scalar() or 0)
        return items, total
