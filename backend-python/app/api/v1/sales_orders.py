from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Permissions
from app.core.response import api_response, paginated_response
from app.core.security import AuthUser, require_permission
from app.schemas.orders import (
    SalesOrderCreateInput,
    SalesOrderFulfillInput,
    SalesOrderReturnInput,
)
from app.services.sales_order_service import SalesOrderService

router = APIRouter(prefix="/sales-orders", tags=["Sales Orders"])


@router.get("")
async def list_sos(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    search: str | None = None,
    status: str | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.SALES_ORDERS_READ)),
    db: AsyncSession = Depends(get_db),
):
    items, total = await SalesOrderService.list(db, page, limit, search, status)
    return paginated_response(items, page, limit, total)


@router.get("/{order_id}")
async def get_so(
    order_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.SALES_ORDERS_READ)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await SalesOrderService.get_by_id(db, order_id))


@router.post("")
async def create_so(
    body: SalesOrderCreateInput,
    user: AuthUser = Depends(require_permission(Permissions.SALES_ORDERS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await SalesOrderService.create(db, body, user.id), status_code=201)


@router.post("/{order_id}/confirm")
async def confirm_so(
    order_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.SALES_ORDERS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await SalesOrderService.confirm(db, order_id))


@router.post("/{order_id}/reserve")
async def reserve_so(
    order_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.SALES_ORDERS_FULFILL)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await SalesOrderService.reserve(db, order_id))


@router.post("/{order_id}/fulfill")
async def fulfill_so(
    order_id: int,
    body: SalesOrderFulfillInput,
    user: AuthUser = Depends(require_permission(Permissions.SALES_ORDERS_FULFILL)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await SalesOrderService.fulfill(db, order_id, body, user.id))


@router.post("/{order_id}/return")
async def return_so(
    order_id: int,
    body: SalesOrderReturnInput,
    user: AuthUser = Depends(require_permission(Permissions.SALES_ORDERS_FULFILL)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await SalesOrderService.return_items(db, order_id, body, user.id))
