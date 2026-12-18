from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.orders import GoodsReceipt, GoodsReceiptItem, PurchaseOrder, PurchaseOrderItem
from app.models.partners import Supplier


class PurchaseOrderRepository:
    @staticmethod
    async def find_many_paginated(
        db: AsyncSession,
        page: int,
        limit: int,
        search: str | None = None,
        status: str | None = None,
    ) -> tuple[list[PurchaseOrder], int]:
        stmt = (
            select(PurchaseOrder)
            .join(PurchaseOrder.supplier)
            .options(
                selectinload(PurchaseOrder.supplier),
                selectinload(PurchaseOrder.warehouse),
                selectinload(PurchaseOrder.items),
            )
        )
        count_stmt = select(func.count(PurchaseOrder.id)).join(PurchaseOrder.supplier)

        filters = []
        if status:
            filters.append(PurchaseOrder.status == status)
        if search:
            like = f"%{search}%"
            filters.append(or_(PurchaseOrder.orderNumber.ilike(like), Supplier.name.ilike(like)))

        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        stmt = stmt.order_by(PurchaseOrder.createdAt.desc()).offset((page - 1) * limit).limit(limit)
        items = list((await db.execute(stmt)).scalars().all())
        total = int((await db.execute(count_stmt)).scalar() or 0)
        return items, total

    @staticmethod
    async def find_by_id(db: AsyncSession, order_id: int) -> PurchaseOrder | None:
        stmt = (
            select(PurchaseOrder)
            .options(
                selectinload(PurchaseOrder.supplier),
                selectinload(PurchaseOrder.warehouse),
                selectinload(PurchaseOrder.items).selectinload(PurchaseOrderItem.product),
                selectinload(PurchaseOrder.receipts).selectinload(GoodsReceipt.items),
            )
            .where(PurchaseOrder.id == order_id)
        )
        return (await db.execute(stmt)).scalar_one_or_none()

    @staticmethod
    async def create(db: AsyncSession, order: PurchaseOrder, items: list[PurchaseOrderItem]) -> PurchaseOrder:
        db.add(order)
        await db.flush()
        for item in items:
            item.purchaseOrderId = order.id
            db.add(item)
        await db.commit()
        return (await PurchaseOrderRepository.find_by_id(db, order.id))  # type: ignore

    @staticmethod
    async def create_receipt(
        db: AsyncSession, receipt: GoodsReceipt, items: list[GoodsReceiptItem]
    ) -> GoodsReceipt:
        db.add(receipt)
        await db.flush()
        for item in items:
            item.goodsReceiptId = receipt.id
            db.add(item)
        await db.flush()
        return receipt

    @staticmethod
    async def find_order_items(db: AsyncSession, order_id: int) -> list[PurchaseOrderItem]:
        stmt = select(PurchaseOrderItem).where(PurchaseOrderItem.purchaseOrderId == order_id)
        return list((await db.execute(stmt)).scalars().all())
