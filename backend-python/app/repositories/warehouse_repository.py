from datetime import datetime, timezone
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.inventory import Warehouse, WarehouseStock


class WarehouseRepository:
    @staticmethod
    async def find_many_paginated(
        db: AsyncSession, page: int, limit: int, search: str | None = None
    ) -> tuple[list[Warehouse], int]:
        filters = [Warehouse.deletedAt.is_(None)]
        if search:
            like = f"%{search}%"
            filters.append(or_(Warehouse.name.ilike(like), Warehouse.code.ilike(like)))

        stmt = (
            select(Warehouse)
            .options(selectinload(Warehouse.manager), selectinload(Warehouse.stocks))
            .where(*filters)
            .order_by(Warehouse.name.asc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
        count_stmt = select(func.count(Warehouse.id)).where(*filters)
        items = list((await db.execute(stmt)).scalars().all())
        total = int((await db.execute(count_stmt)).scalar() or 0)
        return items, total

    @staticmethod
    async def find_by_id(db: AsyncSession, warehouse_id: int) -> Warehouse | None:
        stmt = (
            select(Warehouse)
            .options(
                selectinload(Warehouse.manager),
                selectinload(Warehouse.stocks).selectinload(WarehouseStock.product),
            )
            .where(Warehouse.id == warehouse_id, Warehouse.deletedAt.is_(None))
        )
        return (await db.execute(stmt)).scalar_one_or_none()

    @staticmethod
    async def create(db: AsyncSession, **fields) -> Warehouse:
        warehouse = Warehouse(**fields)
        db.add(warehouse)
        await db.commit()
        return (await WarehouseRepository.find_by_id(db, warehouse.id))  # type: ignore

    @staticmethod
    async def update(db: AsyncSession, warehouse: Warehouse, **fields) -> Warehouse:
        for k, v in fields.items():
            setattr(warehouse, k, v)
        await db.commit()
        return (await WarehouseRepository.find_by_id(db, warehouse.id))  # type: ignore

    @staticmethod
    async def archive(db: AsyncSession, warehouse: Warehouse) -> Warehouse:
        warehouse.status = "INACTIVE"
        warehouse.deletedAt = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        return warehouse
