from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.models.partners import Customer, Supplier
from app.repositories.customer_repository import CustomerRepository
from app.repositories.supplier_repository import SupplierRepository
from app.schemas.catalog import (
    CustomerCreateInput,
    CustomerUpdateInput,
    SupplierCreateInput,
    SupplierUpdateInput,
)


def serialize_supplier(s: Supplier) -> dict:
    return {
        "id": s.id,
        "name": s.name,
        "email": s.email,
        "phone": s.phone,
        "address": s.address,
        "city": s.city,
        "country": s.country,
        "taxId": s.taxId,
        "status": s.status,
        "_count": {
            "purchaseOrders": len(s.purchaseOrders) if "purchaseOrders" in s.__dict__ else 0,
            "products": len(s.products) if "products" in s.__dict__ else 0,
        },
    }


def serialize_customer(c: Customer) -> dict:
    return {
        "id": c.id,
        "name": c.name,
        "email": c.email,
        "phone": c.phone,
        "billingAddress": c.billingAddress,
        "shippingAddress": c.shippingAddress,
        "city": c.city,
        "country": c.country,
        "status": c.status,
        "_count": {"salesOrders": len(c.salesOrders) if "salesOrders" in c.__dict__ else 0},
    }


class SupplierService:
    @staticmethod
    async def list(db: AsyncSession, page: int, limit: int, search: str | None) -> tuple[list[dict], int]:
        items, total = await SupplierRepository.find_many_paginated(db, page, limit, search)
        return [serialize_supplier(s) for s in items], total

    @staticmethod
    async def get_by_id(db: AsyncSession, supplier_id: int) -> dict:
        s = await SupplierRepository.find_by_id(db, supplier_id)
        if not s:
            raise NotFoundError("Supplier not found")
        return serialize_supplier(s)

    @staticmethod
    async def create(db: AsyncSession, data: SupplierCreateInput) -> dict:
        payload = data.model_dump()
        product_ids = payload.pop("productIds", None)
        s = await SupplierRepository.create(db, product_ids=product_ids, **payload)
        return serialize_supplier(s)

    @staticmethod
    async def update(db: AsyncSession, supplier_id: int, data: SupplierUpdateInput) -> dict:
        s = await SupplierRepository.find_by_id(db, supplier_id)
        if not s:
            raise NotFoundError("Supplier not found")
        payload = data.model_dump(exclude_unset=True)
        product_ids = payload.pop("productIds", None)
        updated = await SupplierRepository.update(db, s, product_ids=product_ids, **payload)
        return serialize_supplier(updated)

    @staticmethod
    async def archive(db: AsyncSession, supplier_id: int) -> dict:
        s = await SupplierRepository.find_by_id(db, supplier_id)
        if not s:
            raise NotFoundError("Supplier not found")
        await SupplierRepository.archive(db, s)
        return {"id": supplier_id, "status": "ARCHIVED"}


class CustomerService:
    @staticmethod
    async def list(db: AsyncSession, page: int, limit: int, search: str | None) -> tuple[list[dict], int]:
        items, total = await CustomerRepository.find_many_paginated(db, page, limit, search)
        return [serialize_customer(c) for c in items], total

    @staticmethod
    async def get_by_id(db: AsyncSession, customer_id: int) -> dict:
        c = await CustomerRepository.find_by_id(db, customer_id)
        if not c:
            raise NotFoundError("Customer not found")
        return serialize_customer(c)

    @staticmethod
    async def create(db: AsyncSession, data: CustomerCreateInput) -> dict:
        c = await CustomerRepository.create(db, **data.model_dump())
        return serialize_customer(c)

    @staticmethod
    async def update(db: AsyncSession, customer_id: int, data: CustomerUpdateInput) -> dict:
        c = await CustomerRepository.find_by_id(db, customer_id)
        if not c:
            raise NotFoundError("Customer not found")
        updated = await CustomerRepository.update(db, c, **data.model_dump(exclude_unset=True))
        return serialize_customer(updated)

    @staticmethod
    async def archive(db: AsyncSession, customer_id: int) -> dict:
        c = await CustomerRepository.find_by_id(db, customer_id)
        if not c:
            raise NotFoundError("Customer not found")
        await CustomerRepository.archive(db, c)
        return {"id": customer_id, "status": "ARCHIVED"}
