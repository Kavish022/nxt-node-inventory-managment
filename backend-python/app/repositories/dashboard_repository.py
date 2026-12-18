from datetime import datetime
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.catalog import Category, Product
from app.models.inventory import StockMovement, Warehouse, WarehouseStock
from app.models.orders import PurchaseOrder, SalesOrder
from app.models.partners import Customer, Supplier


class DashboardRepository:
    @staticmethod
    async def get_overview_counts(db: AsyncSession, warehouse_id: int | None = None) -> dict:
        total_products = int((await db.execute(select(func.count(Product.id)).where(Product.deletedAt.is_(None)))).scalar() or 0)
        total_categories = int((await db.execute(select(func.count(Category.id)).where(Category.deletedAt.is_(None)))).scalar() or 0)
        total_suppliers = int((await db.execute(select(func.count(Supplier.id)).where(Supplier.deletedAt.is_(None)))).scalar() or 0)
        total_customers = int((await db.execute(select(func.count(Customer.id)).where(Customer.deletedAt.is_(None)))).scalar() or 0)
        total_po = int((await db.execute(select(func.count(PurchaseOrder.id)))).scalar() or 0)
        total_so = int((await db.execute(select(func.count(SalesOrder.id)))).scalar() or 0)

        stock_stmt = select(WarehouseStock).options(selectinload(WarehouseStock.product))
        if warehouse_id:
            stock_stmt = stock_stmt.where(WarehouseStock.warehouseId == warehouse_id)
        stocks = list((await db.execute(stock_stmt)).scalars().all())

        products = list(
            (
                await db.execute(
                    select(Product)
                    .options(selectinload(Product.stocks))
                    .where(Product.deletedAt.is_(None))
                )
            )
            .scalars()
            .all()
        )
        return {
            "totalProducts": total_products,
            "totalCategories": total_categories,
            "totalSuppliers": total_suppliers,
            "totalCustomers": total_customers,
            "totalPurchaseOrders": total_po,
            "totalSalesOrders": total_so,
            "stocks": stocks,
            "products": products,
        }

    @staticmethod
    async def get_analytics_data(db: AsyncSession, six_months_ago: datetime) -> dict:
        categories = list(
            (
                await db.execute(
                    select(Category)
                    .options(selectinload(Category.products).selectinload(Product.stocks))
                    .where(Category.deletedAt.is_(None))
                )
            )
            .scalars()
            .all()
        )
        warehouses = list(
            (
                await db.execute(
                    select(Warehouse)
                    .options(selectinload(Warehouse.stocks).selectinload(WarehouseStock.product))
                    .where(Warehouse.deletedAt.is_(None))
                )
            )
            .scalars()
            .all()
        )
        products = list(
            (
                await db.execute(
                    select(Product)
                    .options(selectinload(Product.stocks))
                    .where(Product.deletedAt.is_(None))
                )
            )
            .scalars()
            .all()
        )
        pos = list(
            (
                await db.execute(
                    select(PurchaseOrder).where(
                        PurchaseOrder.createdAt >= six_months_ago,
                        PurchaseOrder.status.in_(["APPROVED", "PARTIALLY_RECEIVED", "RECEIVED"]),
                    )
                )
            )
            .scalars()
            .all()
        )
        sos = list(
            (
                await db.execute(
                    select(SalesOrder).where(
                        SalesOrder.createdAt >= six_months_ago,
                        SalesOrder.status.in_(["CONFIRMED", "RESERVED", "PARTIALLY_FULFILLED", "FULFILLED"]),
                    )
                )
            )
            .scalars()
            .all()
        )
        return {
            "categories": categories,
            "warehouses": warehouses,
            "products": products,
            "purchaseOrders": pos,
            "salesOrders": sos,
        }

    @staticmethod
    async def get_recent_activities(db: AsyncSession) -> dict:
        movements = list(
            (
                await db.execute(
                    select(StockMovement)
                    .options(
                        selectinload(StockMovement.product),
                        selectinload(StockMovement.warehouse),
                        selectinload(StockMovement.createdBy),
                    )
                    .order_by(StockMovement.createdAt.desc())
                    .limit(10)
                )
            )
            .scalars()
            .all()
        )
        pos = list(
            (
                await db.execute(
                    select(PurchaseOrder)
                    .options(selectinload(PurchaseOrder.supplier), selectinload(PurchaseOrder.warehouse))
                    .order_by(PurchaseOrder.createdAt.desc())
                    .limit(5)
                )
            )
            .scalars()
            .all()
        )
        sos = list(
            (
                await db.execute(
                    select(SalesOrder)
                    .options(selectinload(SalesOrder.customer), selectinload(SalesOrder.warehouse))
                    .order_by(SalesOrder.createdAt.desc())
                    .limit(5)
                )
            )
            .scalars()
            .all()
        )
        return {"stockMovements": movements, "purchaseOrders": pos, "salesOrders": sos}
