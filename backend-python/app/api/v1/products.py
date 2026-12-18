from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Permissions
from app.core.response import api_response, paginated_response
from app.core.security import AuthUser, require_permission
from app.schemas.catalog import ProductCreateInput, ProductUpdateInput
from app.services.product_service import ProductService

router = APIRouter(prefix="/products", tags=["Products"])


@router.get("")
async def list_products(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    search: str | None = None,
    categoryId: int | None = None,
    status: str | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.PRODUCTS_READ)),
    db: AsyncSession = Depends(get_db),
):
    items, total = await ProductService.list(db, page, limit, search, categoryId, status)
    return paginated_response(items, page, limit, total)


@router.get("/{product_id}")
async def get_product(
    product_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.PRODUCTS_READ)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await ProductService.get_by_id(db, product_id))


@router.post("")
async def create_product(
    body: ProductCreateInput,
    user: AuthUser = Depends(require_permission(Permissions.PRODUCTS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await ProductService.create(db, body, user.id), status_code=201)


@router.patch("/{product_id}")
async def update_product(
    product_id: int,
    body: ProductUpdateInput,
    _user: AuthUser = Depends(require_permission(Permissions.PRODUCTS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await ProductService.update(db, product_id, body))


@router.delete("/{product_id}")
async def delete_product(
    product_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.PRODUCTS_DELETE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await ProductService.archive(db, product_id))
