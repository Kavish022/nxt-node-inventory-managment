from decimal import Decimal
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.catalog import Product
from app.models.inventory import StockMovement, Warehouse, WarehouseStock
from app.models.user import InventorySetting


class InventoryRepository:
    @staticmethod
    async def get_settings(db: AsyncSession) -> InventorySetting | None:
        return (await db.execute(select(InventorySetting).limit(1))).scalar_one_or_none()

    @staticmethod
    async def create_default_settings(db: AsyncSession) -> InventorySetting:
        setting = InventorySetting(allowNegativeStock=False)
        db.add(setting)
        await db.commit()
        await db.refresh(setting)
        return setting

    @staticmethod
    async def update_settings(db: AsyncSession, setting: InventorySetting, allow_negative: bool) -> InventorySetting:
        setting.allowNegativeStock = allow_negative
        await db.commit()
        await db.refresh(setting)
        return setting

    @staticmethod
    async def get_stock(db: AsyncSession, warehouse_id: int, product_id: int) -> WarehouseStock | None:
        stmt = select(WarehouseStock).where(
            WarehouseStock.warehouseId == warehouse_id,
            WarehouseStock.productId == product_id,
        )
        return (await db.execute(stmt)).scalar_one_or_none()

    @staticmethod
    async def upsert_stock(
        db: AsyncSession,
        warehouse_id: int,
        product_id: int,
        quantity: Decimal,
        reserved_quantity: Decimal,
    ) -> WarehouseStock:
        stock = await InventoryRepository.get_stock(db, warehouse_id, product_id)
        if stock:
            stock.quantity = quantity
            stock.reservedQuantity = reserved_quantity
        else:
            stock = WarehouseStock(
                warehouseId=warehouse_id,
                productId=product_id,
                quantity=quantity,
                reservedQuantity=reserved_quantity,
            )
            db.add(stock)
        await db.flush()
        return stock

    @staticmethod
    async def create_movement(db: AsyncSession, **fields) -> StockMovement:
        movement = StockMovement(**fields)
        db.add(movement)
        await db.flush()
        return movement

    @staticmethod
    async def find_stocks_paginated(
        db: AsyncSession,
        page: int,
        limit: int,
        search: str | None = None,
        warehouse_id: int | None = None,
        category_id: int | None = None,
    ) -> tuple[list[WarehouseStock], int]:
        stmt = (
            select(WarehouseStock)
            .join(WarehouseStock.product)
            .join(WarehouseStock.warehouse)
            .options(
                selectinload(WarehouseStock.product).selectinload(Product.category),
                selectinload(WarehouseStock.warehouse),
            )
            .where(Product.deletedAt.is_(None), Warehouse.deletedAt.is_(None))
        )
        count_stmt = (
            select(func.count(WarehouseStock.id))
            .join(WarehouseStock.product)
            .join(WarehouseStock.warehouse)
            .where(Product.deletedAt.is_(None), Warehouse.deletedAt.is_(None))
        )

        extra_filters = []
        if warehouse_id:
            extra_filters.append(WarehouseStock.warehouseId == warehouse_id)
        if category_id:
            extra_filters.append(Product.categoryId == category_id)
        if search:
            like = f"%{search}%"
            extra_filters.append(
                or_(Product.name.ilike(like), Product.sku.ilike(like), Product.barcode.ilike(like))
            )

        if extra_filters:
            stmt = stmt.where(*extra_filters)
            count_stmt = count_stmt.where(*extra_filters)

        stmt = stmt.order_by(WarehouseStock.updatedAt.desc()).offset((page - 1) * limit).limit(limit)
        items = list((await db.execute(stmt)).scalars().all())
        total = int((await db.execute(count_stmt)).scalar() or 0)
        return items, total

    @staticmethod
    async def find_movements_paginated(
        db: AsyncSession,
        page: int,
        limit: int,
        product_id: int | None = None,
        warehouse_id: int | None = None,
        movement_type: str | None = None,
    ) -> tuple[list[StockMovement], int]:
        filters = []
        if product_id:
            filters.append(StockMovement.productId == product_id)
        if warehouse_id:
            filters.append(StockMovement.warehouseId == warehouse_id)
        if movement_type:
            filters.append(StockMovement.type == movement_type)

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
    async def find_product_with_stocks(db: AsyncSession, product_id: int) -> Product | None:
        stmt = select(Product).options(selectinload(Product.stocks)).where(Product.id == product_id)
        return (await db.execute(stmt)).scalar_one_or_none()
