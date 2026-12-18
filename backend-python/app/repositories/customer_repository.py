from datetime import datetime, timezone
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.partners import Customer


class CustomerRepository:
    @staticmethod
    async def find_many_paginated(
        db: AsyncSession, page: int, limit: int, search: str | None = None
    ) -> tuple[list[Customer], int]:
        filters = [Customer.deletedAt.is_(None)]
        if search:
            like = f"%{search}%"
            filters.append(
                or_(Customer.name.ilike(like), Customer.email.ilike(like), Customer.phone.ilike(like))
            )

        stmt = (
            select(Customer)
            .options(selectinload(Customer.salesOrders))
            .where(*filters)
            .order_by(Customer.name.asc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
        count_stmt = select(func.count(Customer.id)).where(*filters)
        items = list((await db.execute(stmt)).scalars().all())
        total = int((await db.execute(count_stmt)).scalar() or 0)
        return items, total

    @staticmethod
    async def find_by_id(db: AsyncSession, customer_id: int) -> Customer | None:
        stmt = (
            select(Customer)
            .options(selectinload(Customer.salesOrders))
            .where(Customer.id == customer_id, Customer.deletedAt.is_(None))
        )
        return (await db.execute(stmt)).scalar_one_or_none()

    @staticmethod
    async def create(db: AsyncSession, **fields) -> Customer:
        customer = Customer(**fields)
        db.add(customer)
        await db.commit()
        return (await CustomerRepository.find_by_id(db, customer.id))  # type: ignore

    @staticmethod
    async def update(db: AsyncSession, customer: Customer, **fields) -> Customer:
        for k, v in fields.items():
            setattr(customer, k, v)
        await db.commit()
        return (await CustomerRepository.find_by_id(db, customer.id))  # type: ignore

    @staticmethod
    async def archive(db: AsyncSession, customer: Customer) -> Customer:
        customer.status = "ARCHIVED"
        customer.deletedAt = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        return customer
