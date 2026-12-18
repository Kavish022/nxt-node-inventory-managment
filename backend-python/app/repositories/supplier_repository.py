from datetime import datetime, timezone
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.partners import Supplier, SupplierProduct


class SupplierRepository:
    @staticmethod
    async def find_many_paginated(
        db: AsyncSession, page: int, limit: int, search: str | None = None
    ) -> tuple[list[Supplier], int]:
        filters = [Supplier.deletedAt.is_(None)]
        if search:
            like = f"%{search}%"
            filters.append(
                or_(Supplier.name.ilike(like), Supplier.email.ilike(like), Supplier.phone.ilike(like))
            )

        stmt = (
            select(Supplier)
            .options(selectinload(Supplier.purchaseOrders), selectinload(Supplier.products))
            .where(*filters)
            .order_by(Supplier.name.asc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
        count_stmt = select(func.count(Supplier.id)).where(*filters)
        items = list((await db.execute(stmt)).scalars().all())
        total = int((await db.execute(count_stmt)).scalar() or 0)
        return items, total

    @staticmethod
    async def find_by_id(db: AsyncSession, supplier_id: int) -> Supplier | None:
        stmt = (
            select(Supplier)
            .options(
                selectinload(Supplier.products).selectinload(SupplierProduct.product),
                selectinload(Supplier.purchaseOrders),
            )
            .where(Supplier.id == supplier_id, Supplier.deletedAt.is_(None))
        )
        return (await db.execute(stmt)).scalar_one_or_none()

    @staticmethod
    async def create(db: AsyncSession, product_ids: list[int] | None = None, **fields) -> Supplier:
        supplier = Supplier(**fields)
        db.add(supplier)
        await db.flush()
        if product_ids:
            for pid in product_ids:
                db.add(SupplierProduct(supplierId=supplier.id, productId=pid))
        await db.commit()
        return (await SupplierRepository.find_by_id(db, supplier.id))  # type: ignore

    @staticmethod
    async def update(
        db: AsyncSession, supplier: Supplier, product_ids: list[int] | None = None, **fields
    ) -> Supplier:
        for k, v in fields.items():
            setattr(supplier, k, v)
        if product_ids is not None:
            await db.execute(delete(SupplierProduct).where(SupplierProduct.supplierId == supplier.id))
            for pid in product_ids:
                db.add(SupplierProduct(supplierId=supplier.id, productId=pid))
        await db.commit()
        return (await SupplierRepository.find_by_id(db, supplier.id))  # type: ignore

    @staticmethod
    async def archive(db: AsyncSession, supplier: Supplier) -> Supplier:
        supplier.status = "ARCHIVED"
        supplier.deletedAt = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        return supplier
