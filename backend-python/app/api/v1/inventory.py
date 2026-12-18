from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Permissions
from app.core.response import api_response, paginated_response
from app.core.security import AuthUser, require_permission
from app.schemas.orders import InventorySettingsInput, StockAdjustInput, StockTransferInput
from app.services.inventory_service import InventoryService

router = APIRouter(prefix="/inventory", tags=["Inventory"])


@router.get("/stock")
async def list_stock(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    search: str | None = None,
    warehouseId: int | None = None,
    categoryId: int | None = None,
    lowStock: bool = False,
    _user: AuthUser = Depends(require_permission(Permissions.INVENTORY_READ)),
    db: AsyncSession = Depends(get_db),
):
    items, total = await InventoryService.list_stock(
        db, page, limit, search, warehouseId, categoryId, lowStock
    )
    return paginated_response(items, page, limit, total)


@router.get("/movements")
async def list_movements(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    productId: int | None = None,
    warehouseId: int | None = None,
    type: str | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.INVENTORY_READ)),
    db: AsyncSession = Depends(get_db),
):
    items, total = await InventoryService.list_movements(db, page, limit, productId, warehouseId, type)
    return paginated_response(items, page, limit, total)


@router.post("/adjust")
async def adjust_stock(
    body: StockAdjustInput,
    user: AuthUser = Depends(require_permission(Permissions.INVENTORY_ADJUST)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await InventoryService.adjust(db, body, user.id))


@router.post("/transfer")
async def transfer_stock(
    body: StockTransferInput,
    user: AuthUser = Depends(require_permission(Permissions.INVENTORY_TRANSFER)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await InventoryService.transfer(db, body, user.id))


@router.get("/settings")
async def get_settings(
    _user: AuthUser = Depends(require_permission(Permissions.INVENTORY_READ)),
    db: AsyncSession = Depends(get_db),
):
    s = await InventoryService.get_settings(db)
    return api_response(data={"id": s.id, "allowNegativeStock": s.allowNegativeStock})


@router.patch("/settings")
async def update_settings(
    body: InventorySettingsInput,
    _user: AuthUser = Depends(require_permission(Permissions.SETTINGS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    s = await InventoryService.update_settings(db, body.allowNegativeStock)
    return api_response(data={"id": s.id, "allowNegativeStock": s.allowNegativeStock})
