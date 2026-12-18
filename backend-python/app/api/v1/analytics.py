from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Permissions
from app.core.response import api_response, paginated_response
from app.core.security import AuthUser, require_permission
from app.services.dashboard_service import DashboardService
from app.services.notification_service import NotificationService
from app.services.reports_service import ReportsService

notifications_router = APIRouter(prefix="/notifications", tags=["Notifications"])
dashboard_router = APIRouter(prefix="/dashboard", tags=["Dashboard"])
reports_router = APIRouter(prefix="/reports", tags=["Reports"])


@notifications_router.get("")
async def list_notifications(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    unreadOnly: bool = False,
    user: AuthUser = Depends(require_permission(Permissions.NOTIFICATIONS_READ)),
    db: AsyncSession = Depends(get_db),
):
    items, total = await NotificationService.list_for_user(db, user.id, page, limit, unreadOnly)
    return paginated_response(items, page, limit, total)


@notifications_router.patch("/{notification_id}/read")
async def mark_notification_read(
    notification_id: int,
    user: AuthUser = Depends(require_permission(Permissions.NOTIFICATIONS_READ)),
    db: AsyncSession = Depends(get_db),
):
    await NotificationService.mark_read(db, notification_id, user.id)
    return api_response(message="Notification marked as read")


@notifications_router.post("/read-all")
async def mark_all_notifications_read(
    user: AuthUser = Depends(require_permission(Permissions.NOTIFICATIONS_READ)),
    db: AsyncSession = Depends(get_db),
):
    await NotificationService.mark_all_read(db, user.id)
    return api_response(message="All notifications marked as read")


@dashboard_router.get("/overview")
async def dashboard_overview(
    warehouseId: int | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.DASHBOARD_READ)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await DashboardService.get_overview(db, warehouseId))


@dashboard_router.get("/analytics")
async def dashboard_analytics(
    warehouseId: int | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.DASHBOARD_READ)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await DashboardService.get_analytics(db, warehouseId))


@dashboard_router.get("/activities")
async def dashboard_activities(
    _user: AuthUser = Depends(require_permission(Permissions.DASHBOARD_READ)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await DashboardService.get_recent_activities(db))


@reports_router.get("/stock-valuation")
async def stock_valuation_report(
    warehouseId: int | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.REPORTS_READ)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await ReportsService.stock_valuation(db, warehouseId))


@reports_router.get("/low-stock")
async def low_stock_report(
    warehouseId: int | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    _user: AuthUser = Depends(require_permission(Permissions.REPORTS_READ)),
    db: AsyncSession = Depends(get_db),
):
    items, total = await ReportsService.low_stock(db, warehouseId, page, limit)
    return paginated_response(items, page, limit, total)


@reports_router.get("/stock-movements")
async def stock_movements_report(
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    productId: int | None = None,
    warehouseId: int | None = None,
    startDate: str | None = None,
    endDate: str | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.REPORTS_READ)),
    db: AsyncSession = Depends(get_db),
):
    items, total = await ReportsService.stock_movements(
        db, page, limit, productId, warehouseId, startDate, endDate
    )
    return paginated_response(items, page, limit, total)


@reports_router.get("/purchases")
async def purchases_report(
    startDate: str | None = None,
    endDate: str | None = None,
    supplierId: int | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.REPORTS_READ)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await ReportsService.purchase_report(db, startDate, endDate, supplierId))


@reports_router.get("/sales")
async def sales_report(
    startDate: str | None = None,
    endDate: str | None = None,
    customerId: int | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.REPORTS_READ)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await ReportsService.sales_report(db, startDate, endDate, customerId))
