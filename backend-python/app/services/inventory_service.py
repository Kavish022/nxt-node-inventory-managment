from decimal import Decimal
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError, UnprocessableEntityError
from app.core.permissions import Permissions
from app.repositories.inventory_repository import InventoryRepository
from app.repositories.notification_repository import NotificationRepository
from app.repositories.product_repository import ProductRepository
from app.repositories.warehouse_repository import WarehouseRepository
from app.schemas.orders import StockAdjustInput, StockTransferInput
from app.utils.stock_math import apply_stock_delta, to_decimal


class InventoryService:
    @staticmethod
    async def get_settings(db: AsyncSession):
        existing = await InventoryRepository.get_settings(db)
        if existing:
            return existing
        return await InventoryRepository.create_default_settings(db)

    @staticmethod
    async def update_settings(db: AsyncSession, allow_negative: bool):
        current = await InventoryService.get_settings(db)
        return await InventoryRepository.update_settings(db, current, allow_negative)

    @staticmethod
    async def apply_movement(
        db: AsyncSession,
        *,
        movement_type: str,
        product_id: int,
        warehouse_id: int,
        quantity_delta: Decimal | int | float | str,
        unit_cost: Decimal | int | float | str | None = None,
        reference_type: str | None = None,
        reference_id: int | None = None,
        notes: str | None = None,
        created_by_id: int | None = None,
        reserved_delta: Decimal | int | float | str = 0,
    ) -> dict:
        settings = await InventoryRepository.get_settings(db)
        allow_negative = settings.allowNegativeStock if settings else False
        delta = to_decimal(quantity_delta)
        res_delta = to_decimal(reserved_delta)

        stock = await InventoryRepository.get_stock(db, warehouse_id, product_id)
        current_qty = stock.quantity if stock else Decimal("0")
        current_reserved = stock.reservedQuantity if stock else Decimal("0")

        try:
            next_qty = apply_stock_delta(current_qty, delta, allow_negative)
        except ValueError as exc:
            raise UnprocessableEntityError("Insufficient stock for this operation") from exc

        next_reserved = current_reserved + res_delta
        if next_reserved < Decimal("0") or next_reserved > next_qty:
            raise UnprocessableEntityError("Reserved quantity is invalid for the available stock")

        upserted = await InventoryRepository.upsert_stock(
            db, warehouse_id, product_id, next_qty, next_reserved
        )
        movement = await InventoryRepository.create_movement(
            db,
            type=movement_type,
            productId=product_id,
            warehouseId=warehouse_id,
            quantity=delta,
            resultingQuantity=next_qty,
            unitCost=to_decimal(unit_cost) if unit_cost is not None else None,
            referenceType=reference_type,
            referenceId=reference_id,
            notes=notes,
            createdById=created_by_id,
        )
        return {"stock": upserted, "movement": movement}

    @staticmethod
    async def adjust(db: AsyncSession, data: StockAdjustInput, created_by_id: int) -> dict:
        product = await ProductRepository.find_by_id(db, data.productId)
        if not product:
            raise NotFoundError("Product not found")
        warehouse = await WarehouseRepository.find_by_id(db, data.warehouseId)
        if not warehouse:
            raise NotFoundError("Warehouse not found")

        if data.type in ("ADJUSTMENT", "RECONCILIATION"):
            current = await InventoryRepository.get_stock(db, data.warehouseId, data.productId)
            current_qty = current.quantity if current else Decimal("0")
            delta = to_decimal(data.quantity) - current_qty
        elif data.type == "STOCK_OUT":
            delta = -abs(to_decimal(data.quantity))
        else:
            delta = abs(to_decimal(data.quantity))

        res = await InventoryService.apply_movement(
            db,
            movement_type=data.type,
            product_id=data.productId,
            warehouse_id=data.warehouseId,
            quantity_delta=delta,
            notes=data.notes,
            created_by_id=created_by_id,
        )
        await db.commit()
        await InventoryService.raise_stock_alerts(db, data.productId)
        return {
            "stock": {
                "id": res["stock"].id,
                "warehouseId": res["stock"].warehouseId,
                "productId": res["stock"].productId,
                "quantity": str(res["stock"].quantity),
                "reservedQuantity": str(res["stock"].reservedQuantity),
            },
            "movement": {
                "id": res["movement"].id,
                "type": res["movement"].type,
                "quantity": str(res["movement"].quantity),
                "resultingQuantity": str(res["movement"].resultingQuantity),
            },
        }

    @staticmethod
    async def transfer(db: AsyncSession, data: StockTransferInput, created_by_id: int) -> dict:
        if data.fromWarehouseId == data.toWarehouseId:
            raise UnprocessableEntityError("Source and destination warehouses must be different")

        outgoing = await InventoryService.apply_movement(
            db,
            movement_type="TRANSFER_OUT",
            product_id=data.productId,
            warehouse_id=data.fromWarehouseId,
            quantity_delta=-abs(to_decimal(data.quantity)),
            notes=data.notes,
            created_by_id=created_by_id,
            reference_type="WAREHOUSE_TRANSFER",
        )
        incoming = await InventoryService.apply_movement(
            db,
            movement_type="TRANSFER_IN",
            product_id=data.productId,
            warehouse_id=data.toWarehouseId,
            quantity_delta=abs(to_decimal(data.quantity)),
            notes=data.notes,
            created_by_id=created_by_id,
            reference_type="WAREHOUSE_TRANSFER",
            reference_id=outgoing["movement"].id,
        )
        outgoing["movement"].referenceId = incoming["movement"].id
        await db.commit()

        await NotificationRepository.create_for_permission(
            db,
            Permissions.INVENTORY_READ,
            "WAREHOUSE_TRANSFER",
            "Warehouse transfer completed",
            f"Transferred {data.quantity} units of product #{data.productId}",
            data.model_dump(),
        )
        return {
            "outgoing": {"movementId": outgoing["movement"].id, "quantity": str(outgoing["stock"].quantity)},
            "incoming": {"movementId": incoming["movement"].id, "quantity": str(incoming["stock"].quantity)},
        }

    @staticmethod
    async def list_stock(
        db: AsyncSession,
        page: int,
        limit: int,
        search: str | None = None,
        warehouse_id: int | None = None,
        category_id: int | None = None,
        low_stock: bool = False,
    ) -> tuple[list[dict], int]:
        items, total = await InventoryRepository.find_stocks_paginated(
            db, page, limit, search, warehouse_id, category_id
        )
        if low_stock:
            items = [i for i in items if i.quantity <= i.product.minStockLevel]
            total = len(items)

        serialized = [
            {
                "id": s.id,
                "warehouseId": s.warehouseId,
                "productId": s.productId,
                "quantity": str(s.quantity),
                "reservedQuantity": str(s.reservedQuantity),
                "warehouse": {"id": s.warehouse.id, "code": s.warehouse.code, "name": s.warehouse.name},
                "product": {
                    "id": s.product.id,
                    "sku": s.product.sku,
                    "name": s.product.name,
                    "minStockLevel": str(s.product.minStockLevel),
                    "category": {"id": s.product.category.id, "name": s.product.category.name}
                    if s.product.category
                    else None,
                },
            }
            for s in items
        ]
        return serialized, total

    @staticmethod
    async def list_movements(
        db: AsyncSession,
        page: int,
        limit: int,
        product_id: int | None = None,
        warehouse_id: int | None = None,
        movement_type: str | None = None,
    ) -> tuple[list[dict], int]:
        items, total = await InventoryRepository.find_movements_paginated(
            db, page, limit, product_id, warehouse_id, movement_type
        )
        serialized = [
            {
                "id": m.id,
                "type": m.type,
                "productId": m.productId,
                "warehouseId": m.warehouseId,
                "quantity": str(m.quantity),
                "resultingQuantity": str(m.resultingQuantity),
                "notes": m.notes,
                "createdAt": m.createdAt.isoformat() if m.createdAt else None,
                "product": {"id": m.product.id, "name": m.product.name, "sku": m.product.sku}
                if m.product
                else None,
                "warehouse": {"id": m.warehouse.id, "name": m.warehouse.name, "code": m.warehouse.code}
                if m.warehouse
                else None,
                "createdBy": {"id": m.createdBy.id, "name": m.createdBy.name} if m.createdBy else None,
            }
            for m in items
        ]
        return serialized, total

    @staticmethod
    async def raise_stock_alerts(db: AsyncSession, product_id: int) -> None:
        product = await InventoryRepository.find_product_with_stocks(db, product_id)
        if not product:
            return
        total = sum((s.quantity for s in product.stocks), Decimal("0"))
        if total <= Decimal("0"):
            await NotificationRepository.create_for_permission(
                db,
                Permissions.INVENTORY_READ,
                "OUT_OF_STOCK",
                "Product is out of stock",
                f"{product.name} ({product.sku}) has reached zero quantity.",
                {"productId": product_id},
            )
        elif total <= product.minStockLevel:
            await NotificationRepository.create_for_permission(
                db,
                Permissions.INVENTORY_READ,
                "LOW_STOCK",
                "Low stock alert",
                f"{product.name} ({product.sku}) is at or below the minimum stock level.",
                {"productId": product_id, "quantity": str(total)},
            )
