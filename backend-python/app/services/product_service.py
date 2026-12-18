from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.models.catalog import Product
from app.repositories.category_repository import CategoryRepository
from app.repositories.product_repository import ProductRepository
from app.schemas.catalog import ProductCreateInput, ProductUpdateInput
from app.utils.stock_math import to_decimal


def serialize_product(p: Product) -> dict:
    return {
        "id": p.id,
        "sku": p.sku,
        "barcode": p.barcode,
        "name": p.name,
        "description": p.description,
        "categoryId": p.categoryId,
        "brand": p.brand,
        "unitOfMeasure": p.unitOfMeasure,
        "costPrice": str(p.costPrice),
        "sellingPrice": str(p.sellingPrice),
        "minStockLevel": str(p.minStockLevel),
        "maxStockLevel": str(p.maxStockLevel) if p.maxStockLevel is not None else None,
        "reorderQuantity": str(p.reorderQuantity),
        "status": p.status,
        "createdAt": p.createdAt.isoformat() if p.createdAt else None,
        "category": {"id": p.category.id, "name": p.category.name, "slug": p.category.slug}
        if "category" in p.__dict__ and p.category
        else None,
        "images": [
            {"id": img.id, "url": img.url, "altText": img.altText, "sortOrder": img.sortOrder}
            for img in (p.images if "images" in p.__dict__ else [])
        ],
        "stocks": [
            {
                "id": st.id,
                "warehouseId": st.warehouseId,
                "productId": st.productId,
                "quantity": str(st.quantity),
                "reservedQuantity": str(st.reservedQuantity),
                "warehouse": {"id": st.warehouse.id, "code": st.warehouse.code, "name": st.warehouse.name}
                if "warehouse" in st.__dict__ and st.warehouse
                else None,
            }
            for st in (p.stocks if "stocks" in p.__dict__ else [])
        ],
    }


class ProductService:
    @staticmethod
    async def list(
        db: AsyncSession,
        page: int,
        limit: int,
        search: str | None = None,
        category_id: int | None = None,
        status: str | None = None,
    ) -> tuple[list[dict], int]:
        items, total = await ProductRepository.find_many_paginated(
            db, page, limit, search, category_id, status
        )
        return [serialize_product(p) for p in items], total

    @staticmethod
    async def get_by_id(db: AsyncSession, product_id: int) -> dict:
        product = await ProductRepository.find_by_id(db, product_id)
        if not product:
            raise NotFoundError("Product not found")
        return serialize_product(product)

    @staticmethod
    async def create(db: AsyncSession, data: ProductCreateInput, created_by_id: int) -> dict:
        category = await CategoryRepository.find_by_id(db, data.categoryId)
        if not category:
            raise NotFoundError("Category not found")

        images = [img.model_dump() for img in data.images] if data.images else None
        product = await ProductRepository.create(
            db,
            images=images,
            sku=data.sku.strip(),
            barcode=data.barcode.strip() if data.barcode else None,
            name=data.name,
            description=data.description,
            categoryId=data.categoryId,
            brand=data.brand,
            unitOfMeasure=data.unitOfMeasure,
            costPrice=to_decimal(data.costPrice),
            sellingPrice=to_decimal(data.sellingPrice),
            minStockLevel=to_decimal(data.minStockLevel),
            maxStockLevel=to_decimal(data.maxStockLevel) if data.maxStockLevel is not None else None,
            reorderQuantity=to_decimal(data.reorderQuantity),
            status=data.status,
            createdById=created_by_id,
        )
        return serialize_product(product)

    @staticmethod
    async def update(db: AsyncSession, product_id: int, data: ProductUpdateInput) -> dict:
        product = await ProductRepository.find_by_id(db, product_id)
        if not product:
            raise NotFoundError("Product not found")

        updates = data.model_dump(exclude_unset=True)
        images = None
        if "images" in updates:
            raw_images = updates.pop("images")
            images = raw_images if raw_images is not None else []
        for decimal_field in ("costPrice", "sellingPrice", "minStockLevel", "maxStockLevel", "reorderQuantity"):
            if decimal_field in updates and updates[decimal_field] is not None:
                updates[decimal_field] = to_decimal(updates[decimal_field])

        updated = await ProductRepository.update(db, product, images=images, **updates)
        return serialize_product(updated)

    @staticmethod
    async def archive(db: AsyncSession, product_id: int) -> dict:
        product = await ProductRepository.find_by_id(db, product_id)
        if not product:
            raise NotFoundError("Product not found")
        await ProductRepository.archive(db, product)
        return {"id": product_id, "status": "ARCHIVED"}
