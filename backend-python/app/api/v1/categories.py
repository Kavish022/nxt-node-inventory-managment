from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Permissions
from app.core.response import api_response, paginated_response
from app.core.security import AuthUser, require_permission
from app.schemas.catalog import CategoryCreateInput, CategoryUpdateInput
from app.services.category_service import CategoryService

router = APIRouter(prefix="/categories", tags=["Categories"])


@router.get("")
async def list_categories(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    search: str | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.CATEGORIES_READ)),
    db: AsyncSession = Depends(get_db),
):
    items, total = await CategoryService.list(db, page, limit, search)
    return paginated_response(items, page, limit, total)


@router.get("/tree")
async def category_tree(
    _user: AuthUser = Depends(require_permission(Permissions.CATEGORIES_READ)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await CategoryService.tree(db))


@router.post("")
async def create_category(
    body: CategoryCreateInput,
    _user: AuthUser = Depends(require_permission(Permissions.CATEGORIES_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await CategoryService.create(db, body), status_code=201)


@router.patch("/{category_id}")
async def update_category(
    category_id: int,
    body: CategoryUpdateInput,
    _user: AuthUser = Depends(require_permission(Permissions.CATEGORIES_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await CategoryService.update(db, category_id, body))


@router.delete("/{category_id}")
async def delete_category(
    category_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.CATEGORIES_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await CategoryService.remove(db, category_id))
