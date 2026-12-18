from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.models.inventory import Warehouse
from app.repositories.warehouse_repository import WarehouseRepository
from app.schemas.catalog import WarehouseCreateInput, WarehouseUpdateInput


def serialize_warehouse(w: Warehouse) -> dict:
    return {
        "id": w.id,
        "code": w.code,
        "name": w.name,
        "address": w.address,
        "city": w.city,
        "country": w.country,
        "managerId": w.managerId,
        "status": w.status,
        "manager": {"id": w.manager.id, "name": w.manager.name, "email": w.manager.email}
        if "manager" in w.__dict__ and w.manager
        else None,
        "_count": {"stocks": len(w.stocks) if "stocks" in w.__dict__ else 0},
    }


class WarehouseService:
    @staticmethod
    async def list(db: AsyncSession, page: int, limit: int, search: str | None) -> tuple[list[dict], int]:
        items, total = await WarehouseRepository.find_many_paginated(db, page, limit, search)
        return [serialize_warehouse(w) for w in items], total

    @staticmethod
    async def get_by_id(db: AsyncSession, warehouse_id: int) -> dict:
        w = await WarehouseRepository.find_by_id(db, warehouse_id)
        if not w:
            raise NotFoundError("Warehouse not found")
        return serialize_warehouse(w)

    @staticmethod
    async def create(db: AsyncSession, data: WarehouseCreateInput) -> dict:
        w = await WarehouseRepository.create(db, **data.model_dump())
        return serialize_warehouse(w)

    @staticmethod
    async def update(db: AsyncSession, warehouse_id: int, data: WarehouseUpdateInput) -> dict:
        w = await WarehouseRepository.find_by_id(db, warehouse_id)
        if not w:
            raise NotFoundError("Warehouse not found")
        updated = await WarehouseRepository.update(db, w, **data.model_dump(exclude_unset=True))
        return serialize_warehouse(updated)

    @staticmethod
    async def archive(db: AsyncSession, warehouse_id: int) -> dict:
        w = await WarehouseRepository.find_by_id(db, warehouse_id)
        if not w:
            raise NotFoundError("Warehouse not found")
        await WarehouseRepository.archive(db, w)
        return {"id": warehouse_id, "status": "INACTIVE"}
