from datetime import datetime, timezone
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.catalog import Product, ProductImage
from app.models.inventory import WarehouseStock


class ProductRepository:
    @staticmethod
    async def find_many_paginated(
        db: AsyncSession,
        page: int,
        limit: int,
        search: str | None = None,
        category_id: int | None = None,
        status: str | None = None,
    ) -> tuple[list[Product], int]:
        filters = [Product.deletedAt.is_(None)]
        if category_id:
            filters.append(Product.categoryId == category_id)
        if status:
            filters.append(Product.status == status)
        if search:
            like = f"%{search}%"
            filters.append(
                or_(
                    Product.name.ilike(like),
                    Product.sku.ilike(like),
                    Product.barcode.ilike(like),
                    Product.brand.ilike(like),
                )
            )

        stmt = (
            select(Product)
            .options(
                selectinload(Product.category),
                selectinload(Product.images),
                selectinload(Product.stocks).selectinload(WarehouseStock.warehouse),
            )
            .where(*filters)
            .order_by(Product.createdAt.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
        count_stmt = select(func.count(Product.id)).where(*filters)
        items = list((await db.execute(stmt)).scalars().all())
        total = int((await db.execute(count_stmt)).scalar() or 0)
        return items, total

    @staticmethod
    async def find_by_id(db: AsyncSession, product_id: int) -> Product | None:
        stmt = (
            select(Product)
            .options(
                selectinload(Product.category),
                selectinload(Product.images),
                selectinload(Product.stocks).selectinload(WarehouseStock.warehouse),
            )
            .where(Product.id == product_id, Product.deletedAt.is_(None))
        )
        return (await db.execute(stmt)).scalar_one_or_none()

    @staticmethod
    async def create(
        db: AsyncSession,
        images: list[dict] | None = None,
        **fields,
    ) -> Product:
        product = Product(**fields)
        db.add(product)
        await db.flush()
        if images:
            for idx, img in enumerate(images):
                db.add(
                    ProductImage(
                        productId=product.id,
                        url=img["url"],
                        altText=img.get("altText"),
                        sortOrder=idx,
                    )
                )
        await db.commit()
        return (await ProductRepository.find_by_id(db, product.id))  # type: ignore

    @staticmethod
    async def update(
        db: AsyncSession,
        product: Product,
        images: list[dict] | None = None,
        **fields,
    ) -> Product:
        for k, v in fields.items():
            setattr(product, k, v)
        if images is not None:
            await db.execute(delete(ProductImage).where(ProductImage.productId == product.id))
            for idx, img in enumerate(images):
                db.add(
                    ProductImage(
                        productId=product.id,
                        url=img["url"],
                        altText=img.get("altText"),
                        sortOrder=idx,
                    )
                )
        await db.commit()
        return (await ProductRepository.find_by_id(db, product.id))  # type: ignore

    @staticmethod
    async def archive(db: AsyncSession, product: Product) -> Product:
        product.status = "ARCHIVED"
        product.deletedAt = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        return product
