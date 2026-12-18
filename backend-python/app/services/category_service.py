from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictError, NotFoundError
from app.models.catalog import Category
from app.repositories.category_repository import CategoryRepository
from app.schemas.catalog import CategoryCreateInput, CategoryUpdateInput
from app.utils.identifiers import slugify


def serialize_category(cat: Category) -> dict:
    return {
        "id": cat.id,
        "name": cat.name,
        "slug": cat.slug,
        "description": cat.description,
        "parentId": cat.parentId,
        "createdAt": cat.createdAt.isoformat() if cat.createdAt else None,
        "_count": {
            "products": len([p for p in cat.products if p.deletedAt is None]) if "products" in cat.__dict__ else 0,
            "children": len([c for c in cat.children if c.deletedAt is None]) if "children" in cat.__dict__ else 0,
        },
    }


class CategoryService:
    @staticmethod
    async def list(db: AsyncSession, page: int, limit: int, search: str | None) -> tuple[list[dict], int]:
        items, total = await CategoryRepository.find_many_paginated(db, page, limit, search)
        return [serialize_category(c) for c in items], total

    @staticmethod
    async def tree(db: AsyncSession) -> list[dict]:
        roots = await CategoryRepository.find_tree(db)
        return [serialize_category(c) for c in roots]

    @staticmethod
    async def create(db: AsyncSession, data: CategoryCreateInput) -> dict:
        if data.parentId:
            parent = await CategoryRepository.find_by_id(db, data.parentId)
            if not parent:
                raise NotFoundError("Parent category not found")

        slug = slugify(data.name)
        existing = await CategoryRepository.find_by_slug(db, slug)
        if existing and existing.deletedAt is None:
            raise ConflictError("A category with this name already exists")

        created = await CategoryRepository.create(
            db,
            name=data.name.strip(),
            slug=slug,
            description=data.description,
            parentId=data.parentId,
        )
        return serialize_category(created)

    @staticmethod
    async def update(db: AsyncSession, category_id: int, data: CategoryUpdateInput) -> dict:
        category = await CategoryRepository.find_by_id(db, category_id)
        if not category:
            raise NotFoundError("Category not found")
        if data.parentId == category_id:
            raise ConflictError("A category cannot be its own parent")

        updates = data.model_dump(exclude_unset=True)
        if "name" in updates and updates["name"]:
            updates["slug"] = slugify(updates["name"])
        updated = await CategoryRepository.update(db, category, **updates)
        return serialize_category(updated)

    @staticmethod
    async def remove(db: AsyncSession, category_id: int) -> dict:
        category = await CategoryRepository.find_by_id(db, category_id)
        if not category:
            raise NotFoundError("Category not found")
        active_products = [p for p in category.products if p.deletedAt is None]
        active_children = [c for c in category.children if c.deletedAt is None]
        if active_products or active_children:
            raise ConflictError("Cannot delete a category that still has products or subcategories")
        await CategoryRepository.soft_delete(db, category)
        return {"id": category_id}
