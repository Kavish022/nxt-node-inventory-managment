from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.orders import (
    SalesFulfillment,
    SalesFulfillmentItem,
    SalesOrder,
    SalesOrderItem,
    SalesReturn,
    SalesReturnItem,
)
from app.models.partners import Customer


class SalesOrderRepository:
    @staticmethod
    async def find_many_paginated(
        db: AsyncSession,
        page: int,
        limit: int,
        search: str | None = None,
        status: str | None = None,
    ) -> tuple[list[SalesOrder], int]:
        stmt = (
            select(SalesOrder)
            .join(SalesOrder.customer)
            .options(
                selectinload(SalesOrder.customer),
                selectinload(SalesOrder.warehouse),
                selectinload(SalesOrder.items),
            )
        )
        count_stmt = select(func.count(SalesOrder.id)).join(SalesOrder.customer)

        filters = []
        if status:
            filters.append(SalesOrder.status == status)
        if search:
            like = f"%{search}%"
            filters.append(or_(SalesOrder.orderNumber.ilike(like), Customer.name.ilike(like)))

        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        stmt = stmt.order_by(SalesOrder.createdAt.desc()).offset((page - 1) * limit).limit(limit)
        items = list((await db.execute(stmt)).scalars().all())
        total = int((await db.execute(count_stmt)).scalar() or 0)
        return items, total

    @staticmethod
    async def find_by_id(db: AsyncSession, order_id: int) -> SalesOrder | None:
        stmt = (
            select(SalesOrder)
            .options(
                selectinload(SalesOrder.customer),
                selectinload(SalesOrder.warehouse),
                selectinload(SalesOrder.items).selectinload(SalesOrderItem.product),
                selectinload(SalesOrder.fulfillments).selectinload(SalesFulfillment.items),
                selectinload(SalesOrder.returns).selectinload(SalesReturn.items),
            )
            .where(SalesOrder.id == order_id)
        )
        return (await db.execute(stmt)).scalar_one_or_none()

    @staticmethod
    async def create(db: AsyncSession, order: SalesOrder, items: list[SalesOrderItem]) -> SalesOrder:
        db.add(order)
        await db.flush()
        for item in items:
            item.salesOrderId = order.id
            db.add(item)
        await db.commit()
        return (await SalesOrderRepository.find_by_id(db, order.id))  # type: ignore

    @staticmethod
    async def create_fulfillment(
        db: AsyncSession, fulfillment: SalesFulfillment, items: list[SalesFulfillmentItem]
    ) -> SalesFulfillment:
        db.add(fulfillment)
        await db.flush()
        for item in items:
            item.fulfillmentId = fulfillment.id
            db.add(item)
        await db.flush()
        return fulfillment

    @staticmethod
    async def create_return(
        db: AsyncSession, sales_return: SalesReturn, items: list[SalesReturnItem]
    ) -> SalesReturn:
        db.add(sales_return)
        await db.flush()
        for item in items:
            item.salesReturnId = sales_return.id
            db.add(item)
        await db.flush()
        return sales_return

    @staticmethod
    async def find_order_items(db: AsyncSession, order_id: int) -> list[SalesOrderItem]:
        stmt = select(SalesOrderItem).where(SalesOrderItem.salesOrderId == order_id)
        return list((await db.execute(stmt)).scalars().all())
