from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ForbiddenError, NotFoundError
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.auth import UpdateProfileInput


def serialize_safe_user(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "name": user.name,
        "avatarUrl": user.avatarUrl,
        "phone": user.phone,
        "jobTitle": user.jobTitle,
        "department": user.department,
        "roleId": user.roleId,
        "role": {
            "id": user.role.id,
            "name": user.role.name,
            "description": user.role.description,
        }
        if user.role
        else None,
        "accountStatus": user.accountStatus,
        "emailVerifiedAt": user.emailVerifiedAt.isoformat() if user.emailVerifiedAt else None,
        "lastLoginAt": user.lastLoginAt.isoformat() if user.lastLoginAt else None,
        "createdAt": user.createdAt.isoformat() if user.createdAt else None,
        "updatedAt": user.updatedAt.isoformat() if user.updatedAt else None,
    }


class UserService:
    @staticmethod
    async def get_profile(db: AsyncSession, user_id: int) -> dict:
        user = await UserRepository.find_by_id(db, user_id)
        if not user:
            raise NotFoundError("User not found")
        return serialize_safe_user(user)

    @staticmethod
    async def update_profile(db: AsyncSession, user_id: int, data: UpdateProfileInput) -> dict:
        user = await UserRepository.find_by_id(db, user_id)
        if not user:
            raise NotFoundError("User not found")

        updates: dict = {}
        fields_set = data.model_fields_set
        if "name" in fields_set and data.name is not None:
            updates["name"] = data.name.strip()
        for optional_field in ("avatarUrl", "phone", "jobTitle", "department"):
            if optional_field in fields_set:
                val = getattr(data, optional_field)
                updates[optional_field] = val.strip() if val and val.strip() else None

        updated = await UserRepository.update_profile(db, user, **updates)
        return serialize_safe_user(updated)

    @staticmethod
    async def list_users(db: AsyncSession, page: int, limit: int, search: str | None) -> tuple[list[dict], int]:
        items, total = await UserRepository.find_many_paginated(db, page, limit, search)
        return [serialize_safe_user(u) for u in items], total

    @staticmethod
    async def update_role(db: AsyncSession, actor_id: int, target_user_id: int, role_id: int) -> dict:
        if actor_id == target_user_id:
            raise ForbiddenError("You cannot change your own role. Ask another administrator.")

        target = await UserRepository.find_by_id(db, target_user_id)
        if not target:
            raise NotFoundError("User not found")

        role = await UserRepository.find_role_by_id(db, role_id)
        if not role:
            raise NotFoundError("Role not found")

        updated = await UserRepository.update_profile(db, target, roleId=role_id)
        return serialize_safe_user(updated)
