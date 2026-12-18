from datetime import datetime
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.catalog import Product
from app.models.inventory import StockMovement, WarehouseStock
from app.models.orders import PurchaseOrder, SalesOrder


class ReportsRepository:
    @staticmethod
    async def get_valuation_stocks(db: AsyncSession, warehouse_id: int | None = None) -> list[WarehouseStock]:
        stmt = (
            select(WarehouseStock)
            .join(WarehouseStock.product)
            .options(
                selectinload(WarehouseStock.warehouse),
                selectinload(WarehouseStock.product).selectinload(Product.category),
            )
            .order_by(Product.name.asc())
        )
        if warehouse_id:
            stmt = stmt.where(WarehouseStock.warehouseId == warehouse_id)
        return list((await db.execute(stmt)).scalars().all())

    @staticmethod
    async def get_products_for_low_stock(db: AsyncSession) -> list[Product]:
        stmt = (
            select(Product)
            .options(selectinload(Product.category), selectinload(Product.stocks))
            .where(Product.deletedAt.is_(None))
        )
        return list((await db.execute(stmt)).scalars().all())

    @staticmethod
    async def get_stock_movements_paginated(
        db: AsyncSession,
        page: int,
        limit: int,
        product_id: int | None = None,
        warehouse_id: int | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> tuple[list[StockMovement], int]:
        filters = []
        if product_id:
            filters.append(StockMovement.productId == product_id)
        if warehouse_id:
            filters.append(StockMovement.warehouseId == warehouse_id)
        if start_date:
            filters.append(StockMovement.createdAt >= start_date)
        if end_date:
            filters.append(StockMovement.createdAt <= end_date)

        stmt = (
            select(StockMovement)
            .options(
                selectinload(StockMovement.product),
                selectinload(StockMovement.warehouse),
                selectinload(StockMovement.createdBy),
            )
            .where(*filters)
            .order_by(StockMovement.createdAt.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
        count_stmt = select(func.count(StockMovement.id)).where(*filters)
        items = list((await db.execute(stmt)).scalars().all())
        total = int((await db.execute(count_stmt)).scalar() or 0)
        return items, total

    @staticmethod
    async def get_purchase_orders_report(
        db: AsyncSession,
        supplier_id: int | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> list[PurchaseOrder]:
        filters = []
        if supplier_id:
            filters.append(PurchaseOrder.supplierId == supplier_id)
        if start_date:
            filters.append(PurchaseOrder.createdAt >= start_date)
        if end_date:
            filters.append(PurchaseOrder.createdAt <= end_date)

        stmt = (
            select(PurchaseOrder)
            .options(
                selectinload(PurchaseOrder.supplier),
                selectinload(PurchaseOrder.warehouse),
                selectinload(PurchaseOrder.items),
            )
            .where(*filters)
            .order_by(PurchaseOrder.createdAt.desc())
        )
        return list((await db.execute(stmt)).scalars().all())

    @staticmethod
    async def get_sales_orders_report(
        db: AsyncSession,
        customer_id: int | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> list[SalesOrder]:
        filters = []
        if customer_id:
            filters.append(SalesOrder.customerId == customer_id)
        if start_date:
            filters.append(SalesOrder.createdAt >= start_date)
        if end_date:
            filters.append(SalesOrder.createdAt <= end_date)

        stmt = (
            select(SalesOrder)
            .options(
                selectinload(SalesOrder.customer),
                selectinload(SalesOrder.warehouse),
                selectinload(SalesOrder.items),
            )
            .where(*filters)
            .order_by(SalesOrder.createdAt.desc())
        )
        return list((await db.execute(stmt)).scalars().all())
