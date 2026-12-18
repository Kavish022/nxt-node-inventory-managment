from datetime import datetime, timezone
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.catalog import Category


class CategoryRepository:
    @staticmethod
    async def find_many_paginated(
        db: AsyncSession, page: int, limit: int, search: str | None = None
    ) -> tuple[list[Category], int]:
        filters = [Category.deletedAt.is_(None)]
        if search:
            filters.append(Category.name.ilike(f"%{search}%"))

        stmt = (
            select(Category)
            .options(selectinload(Category.parent), selectinload(Category.products), selectinload(Category.children))
            .where(*filters)
            .order_by(Category.name.asc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
        count_stmt = select(func.count(Category.id)).where(*filters)
        items = list((await db.execute(stmt)).scalars().all())
        total = int((await db.execute(count_stmt)).scalar() or 0)
        return items, total

    @staticmethod
    async def find_tree(db: AsyncSession) -> list[Category]:
        stmt = (
            select(Category)
            .options(
                selectinload(Category.children).selectinload(Category.children)
            )
            .where(Category.deletedAt.is_(None), Category.parentId.is_(None))
            .order_by(Category.name.asc())
        )
        return list((await db.execute(stmt)).scalars().all())

    @staticmethod
    async def find_by_id(db: AsyncSession, category_id: int) -> Category | None:
        stmt = (
            select(Category)
            .options(selectinload(Category.products), selectinload(Category.children))
            .where(Category.id == category_id, Category.deletedAt.is_(None))
        )
        return (await db.execute(stmt)).scalar_one_or_none()

    @staticmethod
    async def find_by_slug(db: AsyncSession, slug: str) -> Category | None:
        return (await db.execute(select(Category).where(Category.slug == slug))).scalar_one_or_none()

    @staticmethod
    async def create(db: AsyncSession, **fields) -> Category:
        cat = Category(**fields)
        db.add(cat)
        await db.commit()
        await db.refresh(cat)
        return cat

    @staticmethod
    async def update(db: AsyncSession, category: Category, **fields) -> Category:
        for k, v in fields.items():
            setattr(category, k, v)
        await db.commit()
        await db.refresh(category)
        return category

    @staticmethod
    async def soft_delete(db: AsyncSession, category: Category) -> Category:
        category.deletedAt = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        return category
