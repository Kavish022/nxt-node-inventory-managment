from __future__ import annotations

from decimal import Decimal
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BadRequestError, NotFoundError, UnprocessableEntityError
from app.core.permissions import Permissions
from app.models.orders import (
    SalesFulfillment,
    SalesFulfillmentItem,
    SalesOrder,
    SalesOrderItem,
    SalesReturn,
    SalesReturnItem,
)
from app.repositories.notification_repository import NotificationRepository
from app.repositories.sales_order_repository import SalesOrderRepository
from app.schemas.orders import (
    SalesOrderCreateInput,
    SalesOrderFulfillInput,
    SalesOrderReturnInput,
)
from app.services.inventory_service import InventoryService
from app.services.purchase_order_service import compute_order_totals
from app.utils.identifiers import build_document_number
from app.utils.stock_math import money_line_total, to_decimal


def serialize_so(o: SalesOrder) -> dict:
    return {
        "id": o.id,
        "orderNumber": o.orderNumber,
        "customerId": o.customerId,
        "warehouseId": o.warehouseId,
        "status": o.status,
        "subtotal": str(o.subtotal),
        "taxAmount": str(o.taxAmount),
        "discountAmount": str(o.discountAmount),
        "total": str(o.total),
        "notes": o.notes,
        "createdAt": o.createdAt.isoformat() if o.createdAt else None,
        "customer": {"id": o.customer.id, "name": o.customer.name}
        if "customer" in o.__dict__ and o.customer
        else None,
        "warehouse": {"id": o.warehouse.id, "name": o.warehouse.name, "code": o.warehouse.code}
        if "warehouse" in o.__dict__ and o.warehouse
        else None,
        "items": [
            {
                "id": it.id,
                "productId": it.productId,
                "quantity": str(it.quantity),
                "fulfilledQty": str(it.fulfilledQty),
                "reservedQty": str(it.reservedQty),
                "unitPrice": str(it.unitPrice),
                "lineTotal": str(it.lineTotal),
            }
            for it in (o.items if "items" in o.__dict__ else [])
        ],
    }


class SalesOrderService:
    @staticmethod
    async def list(
        db: AsyncSession, page: int, limit: int, search: str | None = None, status: str | None = None
    ) -> tuple[list[dict], int]:
        items, total = await SalesOrderRepository.find_many_paginated(db, page, limit, search, status)
        return [serialize_so(o) for o in items], total

    @staticmethod
    async def get_by_id(db: AsyncSession, order_id: int) -> dict:
        order = await SalesOrderRepository.find_by_id(db, order_id)
        if not order:
            raise NotFoundError("Sales order not found")
        return serialize_so(order)

    @staticmethod
    async def create(db: AsyncSession, data: SalesOrderCreateInput, created_by_id: int) -> dict:
        if not data.items:
            raise BadRequestError("A sales order requires at least one item")
        totals = compute_order_totals(data.items)
        so = SalesOrder(
            orderNumber=build_document_number("SO"),
            customerId=data.customerId,
            warehouseId=data.warehouseId,
            notes=data.notes,
            createdById=created_by_id,
            **totals,
        )
        so_items = []
        for item in data.items:
            line = money_line_total(item.quantity, item.unitPrice, item.taxRate, item.discountAmount)
            so_items.append(
                SalesOrderItem(
                    productId=item.productId,
                    quantity=to_decimal(item.quantity),
                    unitPrice=to_decimal(item.unitPrice),
                    taxRate=to_decimal(item.taxRate),
                    discountAmount=to_decimal(item.discountAmount),
                    lineTotal=line["line_total"],
                )
            )
        created = await SalesOrderRepository.create(db, so, so_items)
        return serialize_so(created)

    @staticmethod
    async def confirm(db: AsyncSession, order_id: int) -> dict:
        order = await SalesOrderRepository.find_by_id(db, order_id)
        if not order:
            raise NotFoundError("Sales order not found")
        if order.status != "DRAFT":
            raise UnprocessableEntityError("Only draft sales orders can be confirmed")
        order.status = "CONFIRMED"
        await db.commit()
        await NotificationRepository.create_for_permission(
            db,
            Permissions.SALES_ORDERS_READ,
            "SALES_ORDER_UPDATE",
            "Sales order confirmed",
            f"{order.orderNumber} was confirmed.",
            {"salesOrderId": order_id},
        )
        return serialize_so(order)

    @staticmethod
    async def reserve(db: AsyncSession, order_id: int) -> dict:
        order = await SalesOrderRepository.find_by_id(db, order_id)
        if not order:
            raise NotFoundError("Sales order not found")
        if order.status not in ("CONFIRMED", "RESERVED"):
            raise UnprocessableEntityError("Only confirmed sales orders can reserve stock")

        for item in order.items:
            remaining = item.quantity - item.reservedQty
            if remaining <= Decimal("0"):
                continue
            await InventoryService.apply_movement(
                db,
                movement_type="RESERVATION",
                product_id=item.productId,
                warehouse_id=order.warehouseId,
                quantity_delta=0,
                reserved_delta=remaining,
                reference_type="SALES_ORDER",
                reference_id=order.id,
            )
            item.reservedQty = item.quantity

        order.status = "RESERVED"
        await db.commit()
        return await SalesOrderService.get_by_id(db, order_id)

    @staticmethod
    async def fulfill(
        db: AsyncSession, order_id: int, data: SalesOrderFulfillInput, created_by_id: int
    ) -> dict:
        order = await SalesOrderRepository.find_by_id(db, order_id)
        if not order:
            raise NotFoundError("Sales order not found")
        if order.status not in ("CONFIRMED", "RESERVED", "PARTIALLY_FULFILLED"):
            raise UnprocessableEntityError("This sales order cannot be fulfilled in its current status")

        fulfillment = SalesFulfillment(
            fulfillmentNo=build_document_number("FUL"),
            salesOrderId=order_id,
            warehouseId=order.warehouseId,
            notes=data.notes,
            createdById=created_by_id,
        )
        f_items = [
            SalesFulfillmentItem(productId=it.productId, quantity=to_decimal(it.quantity)) for it in data.items
        ]
        created_f = await SalesOrderRepository.create_fulfillment(db, fulfillment, f_items)

        for outgoing in data.items:
            line = next((it for it in order.items if it.productId == outgoing.productId), None)
            if not line:
                raise BadRequestError(f"Product {outgoing.productId} is not on this sales order")
            out_qty = to_decimal(outgoing.quantity)
            if out_qty > (line.quantity - line.fulfilledQty):
                raise UnprocessableEntityError("Cannot fulfill more than the ordered quantity")

            reserved_release = min(line.reservedQty, out_qty)
            await InventoryService.apply_movement(
                db,
                movement_type="SALE_FULFILLMENT",
                product_id=outgoing.productId,
                warehouse_id=order.warehouseId,
                quantity_delta=-abs(out_qty),
                reserved_delta=-reserved_release,
                reference_type="SALES_FULFILLMENT",
                reference_id=created_f.id,
                created_by_id=created_by_id,
            )
            line.fulfilledQty = line.fulfilledQty + out_qty
            line.reservedQty = line.reservedQty - reserved_release

        refreshed = await SalesOrderRepository.find_order_items(db, order_id)
        fully_fulfilled = all(it.fulfilledQty >= it.quantity for it in refreshed)
        order.status = "FULFILLED" if fully_fulfilled else "PARTIALLY_FULFILLED"
        await db.commit()

        await NotificationRepository.create_for_permission(
            db,
            Permissions.SALES_ORDERS_READ,
            "SALES_ORDER_UPDATE",
            "Sales order fulfilled",
            f"Fulfillment posted for {order.orderNumber}.",
            {"salesOrderId": order_id},
        )
        for outgoing in data.items:
            await InventoryService.raise_stock_alerts(db, outgoing.productId)

        return {"id": created_f.id, "fulfillmentNo": created_f.fulfillmentNo}

    @staticmethod
    async def return_items(
        db: AsyncSession, order_id: int, data: SalesOrderReturnInput, created_by_id: int
    ) -> dict:
        order = await SalesOrderRepository.find_by_id(db, order_id)
        if not order:
            raise NotFoundError("Sales order not found")
        if order.status not in ("FULFILLED", "PARTIALLY_FULFILLED", "RETURNED"):
            raise UnprocessableEntityError("Only fulfilled sales orders can accept returns")

        ret = SalesReturn(
            returnNumber=build_document_number("RET"),
            salesOrderId=order_id,
            reason=data.reason,
            createdById=created_by_id,
        )
        ret_items = [
            SalesReturnItem(productId=it.productId, quantity=to_decimal(it.quantity)) for it in data.items
        ]
        created_ret = await SalesOrderRepository.create_return(db, ret, ret_items)

        for incoming in data.items:
            await InventoryService.apply_movement(
                db,
                movement_type="SALE_RETURN",
                product_id=incoming.productId,
                warehouse_id=order.warehouseId,
                quantity_delta=abs(to_decimal(incoming.quantity)),
                reference_type="SALES_RETURN",
                reference_id=created_ret.id,
                created_by_id=created_by_id,
            )

        order.status = "RETURNED"
        await db.commit()
        return {"id": created_ret.id, "returnNumber": created_ret.returnNumber}
