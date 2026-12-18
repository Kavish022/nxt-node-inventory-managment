from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Permissions
from app.core.response import api_response, paginated_response
from app.core.security import AuthUser, require_permission
from app.schemas.catalog import WarehouseCreateInput, WarehouseUpdateInput
from app.services.warehouse_service import WarehouseService

router = APIRouter(prefix="/warehouses", tags=["Warehouses"])


@router.get("")
async def list_warehouses(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    search: str | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.WAREHOUSES_READ)),
    db: AsyncSession = Depends(get_db),
):
    items, total = await WarehouseService.list(db, page, limit, search)
    return paginated_response(items, page, limit, total)


@router.get("/{warehouse_id}")
async def get_warehouse(
    warehouse_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.WAREHOUSES_READ)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await WarehouseService.get_by_id(db, warehouse_id))


@router.post("")
async def create_warehouse(
    body: WarehouseCreateInput,
    _user: AuthUser = Depends(require_permission(Permissions.WAREHOUSES_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await WarehouseService.create(db, body), status_code=201)


@router.patch("/{warehouse_id}")
async def update_warehouse(
    warehouse_id: int,
    body: WarehouseUpdateInput,
    _user: AuthUser = Depends(require_permission(Permissions.WAREHOUSES_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await WarehouseService.update(db, warehouse_id, body))


@router.delete("/{warehouse_id}")
async def delete_warehouse(
    warehouse_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.WAREHOUSES_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await WarehouseService.archive(db, warehouse_id))
