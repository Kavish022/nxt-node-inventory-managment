from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BadRequestError, NotFoundError, UnprocessableEntityError
from app.core.permissions import Permissions
from app.models.orders import GoodsReceipt, GoodsReceiptItem, PurchaseOrder, PurchaseOrderItem
from app.repositories.notification_repository import NotificationRepository
from app.repositories.purchase_order_repository import PurchaseOrderRepository
from app.schemas.orders import OrderItemInput, PurchaseOrderCreateInput, PurchaseOrderReceiveInput
from app.services.inventory_service import InventoryService
from app.utils.identifiers import build_document_number
from app.utils.stock_math import money_line_total, to_decimal


def compute_order_totals(items: list[OrderItemInput]) -> dict[str, Decimal]:
    subtotal = Decimal("0")
    tax = Decimal("0")
    discount = Decimal("0")
    total = Decimal("0")
    for item in items:
        line = money_line_total(item.quantity, item.unitPrice, item.taxRate, item.discountAmount)
        subtotal += line["subtotal"]
        tax += line["tax_amount"]
        discount += to_decimal(item.discountAmount)
        total += line["line_total"]
    return {"subtotal": subtotal, "taxAmount": tax, "discountAmount": discount, "total": total}


def serialize_po(o: PurchaseOrder) -> dict:
    return {
        "id": o.id,
        "orderNumber": o.orderNumber,
        "supplierId": o.supplierId,
        "warehouseId": o.warehouseId,
        "status": o.status,
        "subtotal": str(o.subtotal),
        "taxAmount": str(o.taxAmount),
        "discountAmount": str(o.discountAmount),
        "total": str(o.total),
        "notes": o.notes,
        "createdAt": o.createdAt.isoformat() if o.createdAt else None,
        "supplier": {"id": o.supplier.id, "name": o.supplier.name} if "supplier" in o.__dict__ and o.supplier else None,
        "warehouse": {"id": o.warehouse.id, "name": o.warehouse.name, "code": o.warehouse.code}
        if "warehouse" in o.__dict__ and o.warehouse
        else None,
        "items": [
            {
                "id": it.id,
                "productId": it.productId,
                "quantity": str(it.quantity),
                "receivedQty": str(it.receivedQty),
                "unitPrice": str(it.unitPrice),
                "lineTotal": str(it.lineTotal),
            }
            for it in (o.items if "items" in o.__dict__ else [])
        ],
    }


class PurchaseOrderService:
    @staticmethod
    async def list(
        db: AsyncSession, page: int, limit: int, search: str | None = None, status: str | None = None
    ) -> tuple[list[dict], int]:
        items, total = await PurchaseOrderRepository.find_many_paginated(db, page, limit, search, status)
        return [serialize_po(o) for o in items], total

    @staticmethod
    async def get_by_id(db: AsyncSession, order_id: int) -> dict:
        order = await PurchaseOrderRepository.find_by_id(db, order_id)
        if not order:
            raise NotFoundError("Purchase order not found")
        return serialize_po(order)

    @staticmethod
    async def create(db: AsyncSession, data: PurchaseOrderCreateInput, created_by_id: int) -> dict:
        if not data.items:
            raise BadRequestError("A purchase order requires at least one item")
        totals = compute_order_totals(data.items)
        po = PurchaseOrder(
            orderNumber=build_document_number("PO"),
            supplierId=data.supplierId,
            warehouseId=data.warehouseId,
            notes=data.notes,
            createdById=created_by_id,
            **totals,
        )
        po_items = []
        for item in data.items:
            line = money_line_total(item.quantity, item.unitPrice, item.taxRate, item.discountAmount)
            po_items.append(
                PurchaseOrderItem(
                    productId=item.productId,
                    quantity=to_decimal(item.quantity),
                    unitPrice=to_decimal(item.unitPrice),
                    taxRate=to_decimal(item.taxRate),
                    discountAmount=to_decimal(item.discountAmount),
                    lineTotal=line["line_total"],
                )
            )
        created = await PurchaseOrderRepository.create(db, po, po_items)
        return serialize_po(created)

    @staticmethod
    async def submit(db: AsyncSession, order_id: int) -> dict:
        order = await PurchaseOrderRepository.find_by_id(db, order_id)
        if not order:
            raise NotFoundError("Purchase order not found")
        if order.status != "DRAFT":
            raise UnprocessableEntityError("Only draft purchase orders can be submitted")
        order.status = "PENDING_APPROVAL"
        await db.commit()
        await NotificationRepository.create_for_permission(
            db,
            Permissions.PURCHASE_ORDERS_APPROVE,
            "PURCHASE_ORDER_APPROVAL",
            "Purchase order awaiting approval",
            f"{order.orderNumber} is pending approval.",
            {"purchaseOrderId": order_id},
        )
        return serialize_po(order)

    @staticmethod
    async def approve(db: AsyncSession, order_id: int) -> dict:
        order = await PurchaseOrderRepository.find_by_id(db, order_id)
        if not order:
            raise NotFoundError("Purchase order not found")
        if order.status != "PENDING_APPROVAL":
            raise UnprocessableEntityError("Only pending purchase orders can be approved")
        order.status = "APPROVED"
        order.approvedAt = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        return serialize_po(order)

    @staticmethod
    async def cancel(db: AsyncSession, order_id: int) -> dict:
        order = await PurchaseOrderRepository.find_by_id(db, order_id)
        if not order:
            raise NotFoundError("Purchase order not found")
        if order.status in ("RECEIVED", "CANCELLED"):
            raise UnprocessableEntityError("This purchase order cannot be cancelled")
        order.status = "CANCELLED"
        order.cancelledAt = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        return serialize_po(order)

    @staticmethod
    async def receive(
        db: AsyncSession, order_id: int, data: PurchaseOrderReceiveInput, created_by_id: int
    ) -> dict:
        order = await PurchaseOrderRepository.find_by_id(db, order_id)
        if not order:
            raise NotFoundError("Purchase order not found")
        if order.status not in ("APPROVED", "PARTIALLY_RECEIVED"):
            raise UnprocessableEntityError("Goods can only be received against approved purchase orders")

        receipt = GoodsReceipt(
            receiptNumber=build_document_number("GRN"),
            purchaseOrderId=order_id,
            warehouseId=order.warehouseId,
            notes=data.notes,
            createdById=created_by_id,
        )
        receipt_items = [
            GoodsReceiptItem(productId=it.productId, quantity=to_decimal(it.quantity)) for it in data.items
        ]
        created_receipt = await PurchaseOrderRepository.create_receipt(db, receipt, receipt_items)

        for incoming in data.items:
            line = next((it for it in order.items if it.productId == incoming.productId), None)
            if not line:
                raise BadRequestError(f"Product {incoming.productId} is not on this purchase order")
            remaining = line.quantity - line.receivedQty
            inc_qty = to_decimal(incoming.quantity)
            if inc_qty > remaining:
                raise UnprocessableEntityError(
                    f"Cannot receive more than outstanding quantity for product {line.product.name}"
                )
            line.receivedQty = line.receivedQty + inc_qty
            await InventoryService.apply_movement(
                db,
                movement_type="PURCHASE_RECEIPT",
                product_id=incoming.productId,
                warehouse_id=order.warehouseId,
                quantity_delta=inc_qty,
                unit_cost=line.unitPrice,
                reference_type="GOODS_RECEIPT",
                reference_id=created_receipt.id,
                created_by_id=created_by_id,
            )

        refreshed = await PurchaseOrderRepository.find_order_items(db, order_id)
        fully_received = all(it.receivedQty >= it.quantity for it in refreshed)
        order.status = "RECEIVED" if fully_received else "PARTIALLY_RECEIVED"
        await db.commit()

        await NotificationRepository.create_for_permission(
            db,
            Permissions.PURCHASE_ORDERS_READ,
            "PURCHASE_ORDER_RECEIVED",
            "Purchase order goods received",
            f"Goods were received for {order.orderNumber}.",
            {"purchaseOrderId": order_id},
        )
        for incoming in data.items:
            await InventoryService.raise_stock_alerts(db, incoming.productId)

        return {"id": created_receipt.id, "receiptNumber": created_receipt.receiptNumber}
