from datetime import datetime
from decimal import Decimal
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.dashboard_repository import DashboardRepository


class DashboardService:
    @staticmethod
    async def get_overview(db: AsyncSession, warehouse_id: int | None = None) -> dict:
        m = await DashboardRepository.get_overview_counts(db, warehouse_id)
        total_qty = Decimal("0")
        total_val = Decimal("0")
        for s in m["stocks"]:
            total_qty += s.quantity
            total_val += s.quantity * s.product.costPrice

        low_count = 0
        out_count = 0
        for p in m["products"]:
            qty = sum(
                (st.quantity for st in p.stocks if not warehouse_id or st.warehouseId == warehouse_id),
                Decimal("0"),
            )
            if qty <= Decimal("0"):
                out_count += 1
            elif qty <= p.minStockLevel:
                low_count += 1

        return {
            "totalProducts": m["totalProducts"],
            "totalCategories": m["totalCategories"],
            "totalStockQuantity": round(float(total_qty), 2),
            "totalInventoryValue": round(float(total_val), 2),
            "lowStockCount": low_count,
            "outOfStockCount": out_count,
            "totalSuppliers": m["totalSuppliers"],
            "totalCustomers": m["totalCustomers"],
            "totalPurchaseOrders": m["totalPurchaseOrders"],
            "totalSalesOrders": m["totalSalesOrders"],
        }

    @staticmethod
    async def get_analytics(db: AsyncSession, warehouse_id: int | None = None) -> dict:
        now = datetime.utcnow()
        month = now.month - 5
        year = now.year
        while month <= 0:
            month += 12
            year -= 1
        six_months_ago = datetime(year, month, 1)

        data = await DashboardRepository.get_analytics_data(db, six_months_ago)

        category_dist = []
        for cat in data["categories"]:
            qty = Decimal("0")
            for prod in cat.products:
                if prod.deletedAt is not None:
                    continue
                for st in prod.stocks:
                    if not warehouse_id or st.warehouseId == warehouse_id:
                        qty += st.quantity
            if qty > 0:
                category_dist.append(
                    {"categoryId": cat.id, "categoryName": cat.name, "totalQuantity": round(float(qty), 2)}
                )

        warehouse_dist = []
        for w in data["warehouses"]:
            qty = sum((st.quantity for st in w.stocks), Decimal("0"))
            val = sum((st.quantity * st.product.costPrice for st in w.stocks), Decimal("0"))
            warehouse_dist.append(
                {
                    "warehouseId": w.id,
                    "code": w.code,
                    "name": w.name,
                    "totalQuantity": round(float(qty), 2),
                    "totalValue": round(float(val), 2),
                }
            )

        low_alerts = []
        for p in data["products"]:
            qty = sum((st.quantity for st in p.stocks), Decimal("0"))
            if qty <= p.minStockLevel:
                low_alerts.append(
                    {
                        "id": p.id,
                        "name": p.name,
                        "sku": p.sku,
                        "currentStock": round(float(qty), 2),
                        "minStockLevel": float(p.minStockLevel),
                        "reorderQuantity": float(p.reorderQuantity),
                    }
                )
        low_alerts = low_alerts[:10]

        trends: dict[str, dict] = {}
        for offset in range(5, -1, -1):
            m_val = now.month - offset
            y_val = now.year
            while m_val <= 0:
                m_val += 12
                y_val -= 1
            d = datetime(y_val, m_val, 1)
            key = f"{y_val}-{m_val:02d}"
            trends[key] = {"month": d.strftime("%b"), "purchases": 0.0, "sales": 0.0}

        for po in data["purchaseOrders"]:
            key = f"{po.createdAt.year}-{po.createdAt.month:02d}"
            if key in trends:
                trends[key]["purchases"] += float(po.total)

        for so in data["salesOrders"]:
            key = f"{so.createdAt.year}-{so.createdAt.month:02d}"
            if key in trends:
                trends[key]["sales"] += float(so.total)

        return {
            "categoryDistribution": category_dist,
            "warehouseDistribution": warehouse_dist,
            "lowStockAlerts": low_alerts,
            "monthlyTrends": list(trends.values()),
        }

    @staticmethod
    async def get_recent_activities(db: AsyncSession) -> dict:
        data = await DashboardRepository.get_recent_activities(db)
        return {
            "stockMovements": [
                {
                    "id": m.id,
                    "type": m.type,
                    "quantity": str(m.quantity),
                    "createdAt": m.createdAt.isoformat() if m.createdAt else None,
                    "product": {"name": m.product.name, "sku": m.product.sku} if m.product else None,
                    "warehouse": {"name": m.warehouse.name, "code": m.warehouse.code} if m.warehouse else None,
                    "createdBy": {"name": m.createdBy.name} if m.createdBy else None,
                }
                for m in data["stockMovements"]
            ],
            "purchaseOrders": [
                {
                    "id": po.id,
                    "orderNumber": po.orderNumber,
                    "status": po.status,
                    "total": str(po.total),
                    "createdAt": po.createdAt.isoformat() if po.createdAt else None,
                    "supplier": {"name": po.supplier.name} if po.supplier else None,
                    "warehouse": {"name": po.warehouse.name} if po.warehouse else None,
                }
                for po in data["purchaseOrders"]
            ],
            "salesOrders": [
                {
                    "id": so.id,
                    "orderNumber": so.orderNumber,
                    "status": so.status,
                    "total": str(so.total),
                    "createdAt": so.createdAt.isoformat() if so.createdAt else None,
                    "customer": {"name": so.customer.name} if so.customer else None,
                    "warehouse": {"name": so.warehouse.name} if so.warehouse else None,
                }
                for so in data["salesOrders"]
            ],
        }
