from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Permissions
from app.core.response import api_response, paginated_response
from app.core.security import AuthUser, require_permission
from app.schemas.catalog import (
    CustomerCreateInput,
    CustomerUpdateInput,
    SupplierCreateInput,
    SupplierUpdateInput,
)
from app.services.partner_service import CustomerService, SupplierService

suppliers_router = APIRouter(prefix="/suppliers", tags=["Suppliers"])
customers_router = APIRouter(prefix="/customers", tags=["Customers"])


@suppliers_router.get("")
async def list_suppliers(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    search: str | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.SUPPLIERS_READ)),
    db: AsyncSession = Depends(get_db),
):
    items, total = await SupplierService.list(db, page, limit, search)
    return paginated_response(items, page, limit, total)


@suppliers_router.get("/{supplier_id}")
async def get_supplier(
    supplier_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.SUPPLIERS_READ)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await SupplierService.get_by_id(db, supplier_id))


@suppliers_router.post("")
async def create_supplier(
    body: SupplierCreateInput,
    _user: AuthUser = Depends(require_permission(Permissions.SUPPLIERS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await SupplierService.create(db, body), status_code=201)


@suppliers_router.patch("/{supplier_id}")
async def update_supplier(
    supplier_id: int,
    body: SupplierUpdateInput,
    _user: AuthUser = Depends(require_permission(Permissions.SUPPLIERS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await SupplierService.update(db, supplier_id, body))


@suppliers_router.delete("/{supplier_id}")
async def delete_supplier(
    supplier_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.SUPPLIERS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await SupplierService.archive(db, supplier_id))


@customers_router.get("")
async def list_customers(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    search: str | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.CUSTOMERS_READ)),
    db: AsyncSession = Depends(get_db),
):
    items, total = await CustomerService.list(db, page, limit, search)
    return paginated_response(items, page, limit, total)


@customers_router.get("/{customer_id}")
async def get_customer(
    customer_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.CUSTOMERS_READ)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await CustomerService.get_by_id(db, customer_id))


@customers_router.post("")
async def create_customer(
    body: CustomerCreateInput,
    _user: AuthUser = Depends(require_permission(Permissions.CUSTOMERS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await CustomerService.create(db, body), status_code=201)


@customers_router.patch("/{customer_id}")
async def update_customer(
    customer_id: int,
    body: CustomerUpdateInput,
    _user: AuthUser = Depends(require_permission(Permissions.CUSTOMERS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await CustomerService.update(db, customer_id, body))


@customers_router.delete("/{customer_id}")
async def delete_customer(
    customer_id: int,
    _user: AuthUser = Depends(require_permission(Permissions.CUSTOMERS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    return api_response(data=await CustomerService.archive(db, customer_id))
