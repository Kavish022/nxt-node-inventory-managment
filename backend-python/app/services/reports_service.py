from datetime import datetime
from decimal import Decimal
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.reports_repository import ReportsRepository


class ReportsService:
    @staticmethod
    async def stock_valuation(db: AsyncSession, warehouse_id: int | None = None) -> dict:
        stocks = await ReportsRepository.get_valuation_stocks(db, warehouse_id)
        total_cost = Decimal("0")
        total_retail = Decimal("0")
        total_qty = Decimal("0")
        rows = []
        for s in stocks:
            line_cost = s.quantity * s.product.costPrice
            line_retail = s.quantity * s.product.sellingPrice
            total_qty += s.quantity
            total_cost += line_cost
            total_retail += line_retail
            rows.append(
                {
                    "stockId": s.id,
                    "warehouseCode": s.warehouse.code,
                    "warehouseName": s.warehouse.name,
                    "sku": s.product.sku,
                    "productName": s.product.name,
                    "category": s.product.category.name if s.product.category else "Uncategorized",
                    "quantity": float(s.quantity),
                    "reservedQuantity": float(s.reservedQuantity),
                    "availableQuantity": float(s.quantity - s.reservedQuantity),
                    "costPrice": float(s.product.costPrice),
                    "sellingPrice": float(s.product.sellingPrice),
                    "valuationAtCost": round(float(line_cost), 2),
                    "valuationAtRetail": round(float(line_retail), 2),
                }
            )
        return {
            "summary": {
                "totalItems": len(rows),
                "totalQuantity": round(float(total_qty), 2),
                "totalValuationAtCost": round(float(total_cost), 2),
                "totalValuationAtRetail": round(float(total_retail), 2),
            },
            "items": rows,
        }

    @staticmethod
    async def low_stock(
        db: AsyncSession, warehouse_id: int | None = None, page: int = 1, limit: int = 50
    ) -> tuple[list[dict], int]:
        products = await ReportsRepository.get_products_for_low_stock(db)
        low_items = []
        for p in products:
            qty = sum(
                (st.quantity for st in p.stocks if not warehouse_id or st.warehouseId == warehouse_id),
                Decimal("0"),
            )
            if qty <= p.minStockLevel:
                low_items.append(
                    {
                        "id": p.id,
                        "sku": p.sku,
                        "name": p.name,
                        "category": p.category.name if p.category else "Uncategorized",
                        "currentStock": round(float(qty), 2),
                        "minStockLevel": float(p.minStockLevel),
                        "reorderQuantity": float(p.reorderQuantity),
                        "deficit": round(float(p.minStockLevel - qty), 2),
                    }
                )
        total = len(low_items)
        return low_items[(page - 1) * limit : page * limit], total

    @staticmethod
    async def stock_movements(
        db: AsyncSession,
        page: int = 1,
        limit: int = 50,
        product_id: int | None = None,
        warehouse_id: int | None = None,
        start_date: str | None = None,
        end_date: str | None = None,
    ) -> tuple[list[dict], int]:
        sd = datetime.fromisoformat(start_date) if start_date else None
        ed = datetime.fromisoformat(end_date) if end_date else None
        items, total = await ReportsRepository.get_stock_movements_paginated(
            db, page, limit, product_id, warehouse_id, sd, ed
        )
        serialized = [
            {
                "id": m.id,
                "type": m.type,
                "quantity": str(m.quantity),
                "resultingQuantity": str(m.resultingQuantity),
                "createdAt": m.createdAt.isoformat() if m.createdAt else None,
                "product": {"id": m.product.id, "sku": m.product.sku, "name": m.product.name}
                if m.product
                else None,
                "warehouse": {"id": m.warehouse.id, "code": m.warehouse.code, "name": m.warehouse.name}
                if m.warehouse
                else None,
                "createdBy": {"id": m.createdBy.id, "name": m.createdBy.name, "email": m.createdBy.email}
                if m.createdBy
                else None,
            }
            for m in items
        ]
        return serialized, total

    @staticmethod
    async def purchase_report(
        db: AsyncSession,
        start_date: str | None = None,
        end_date: str | None = None,
        supplier_id: int | None = None,
    ) -> dict:
        sd = datetime.fromisoformat(start_date) if start_date else None
        ed = datetime.fromisoformat(end_date) if end_date else None
        orders = await ReportsRepository.get_purchase_orders_report(db, supplier_id, sd, ed)
        total_spend = sum((o.total for o in orders), Decimal("0"))
        return {
            "summary": {"totalOrders": len(orders), "totalSpend": round(float(total_spend), 2)},
            "orders": [
                {
                    "id": o.id,
                    "orderNumber": o.orderNumber,
                    "status": o.status,
                    "total": str(o.total),
                    "createdAt": o.createdAt.isoformat() if o.createdAt else None,
                    "supplier": {"name": o.supplier.name} if o.supplier else None,
                    "warehouse": {"name": o.warehouse.name} if o.warehouse else None,
                }
                for o in orders
            ],
        }

    @staticmethod
    async def sales_report(
        db: AsyncSession,
        start_date: str | None = None,
        end_date: str | None = None,
        customer_id: int | None = None,
    ) -> dict:
        sd = datetime.fromisoformat(start_date) if start_date else None
        ed = datetime.fromisoformat(end_date) if end_date else None
        orders = await ReportsRepository.get_sales_orders_report(db, customer_id, sd, ed)
        total_rev = sum((o.total for o in orders), Decimal("0"))
        return {
            "summary": {"totalOrders": len(orders), "totalRevenue": round(float(total_rev), 2)},
            "orders": [
                {
                    "id": o.id,
                    "orderNumber": o.orderNumber,
                    "status": o.status,
                    "total": str(o.total),
                    "createdAt": o.createdAt.isoformat() if o.createdAt else None,
                    "customer": {"name": o.customer.name} if o.customer else None,
                    "warehouse": {"name": o.warehouse.name} if o.warehouse else None,
                }
                for o in orders
            ],
        }
