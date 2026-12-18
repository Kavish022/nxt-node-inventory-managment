from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Permissions
from app.core.response import api_response, paginated_response
from app.core.security import AuthUser, require_permission
from app.schemas.orders import PurchaseOrderCreateInput, PurchaseOrderReceiveInput
from app.services.purchase_order_service import PurchaseOrderService

router = APIRouter(prefix="/purchase-orders", tags=["Purchase Orders"])


@router.get("")
async def list_pos(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    search: str | None = None,
    status: str | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.PURCHASE_ORDERS_READ)),
    db: AsyncSession = Depends(get_db),
):
    items, total = await PurchaseOrderService.list(db, page, limit, search, status)
    return paginated_response(items, page, limit, total)


@router.get("/{order_id}")
async def get_po(
    order_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.PURCHASE_ORDERS_READ)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await PurchaseOrderService.get_by_id(db, order_id))


@router.post("")
async def create_po(
    body: PurchaseOrderCreateInput,
    user: AuthUser = Depends(require_permission(Permissions.PURCHASE_ORDERS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await PurchaseOrderService.create(db, body, user.id), status_code=201)


@router.post("/{order_id}/submit")
async def submit_po(
    order_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.PURCHASE_ORDERS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await PurchaseOrderService.submit(db, order_id))


@router.post("/{order_id}/approve")
async def approve_po(
    order_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.PURCHASE_ORDERS_APPROVE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await PurchaseOrderService.approve(db, order_id))


@router.post("/{order_id}/cancel")
async def cancel_po(
    order_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.PURCHASE_ORDERS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await PurchaseOrderService.cancel(db, order_id))


@router.post("/{order_id}/receive")
async def receive_po(
    order_id: int,
    body: PurchaseOrderReceiveInput,
    user: AuthUser = Depends(require_permission(Permissions.PURCHASE_ORDERS_RECEIVE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await PurchaseOrderService.receive(db, order_id, body, user.id))
