from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.exceptions import BadRequestError
from app.core.permissions import Permissions
from app.core.response import api_response, paginated_response
from app.core.security import AuthUser, get_current_user, require_permission
from app.repositories.user_repository import UserRepository
from app.schemas.auth import UpdateProfileInput, UpdateUserRoleInput
from app.services.user_service import UserService
from app.utils.cloudinary_client import upload_avatar_to_cloudinary

router = APIRouter(prefix="/users", tags=["Users"])

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_AVATAR_BYTES = 2 * 1024 * 1024  # 2 MB


@router.get("/me")
async def get_me(user: AuthUser = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return api_response(data=await UserService.get_profile(db, user.id))


@router.patch("/me")
async def update_me(
    body: UpdateProfileInput,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    updated = await UserService.update_profile(db, user.id, body)
    return api_response(data=updated, message="Profile updated successfully")


@router.post("/me/avatar")
async def upload_avatar(
    avatar: UploadFile = File(...),
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if avatar.content_type not in ALLOWED_IMAGE_TYPES:
        raise BadRequestError("Only JPG, PNG, and WebP images are allowed.")

    contents = await avatar.read()
    if not contents:
        raise BadRequestError("Uploaded image file is empty.")
    if len(contents) > MAX_AVATAR_BYTES:
        raise BadRequestError("Image must be 2 MB or smaller.")

    secure_url = await upload_avatar_to_cloudinary(contents, user.id)
    updated = await UserService.update_profile(
        db, user.id, UpdateProfileInput(avatarUrl=secure_url)
    )
    return api_response(data=updated, message="Profile picture updated successfully")


@router.get("/roles")
async def list_roles(
    user: AuthUser = Depends(require_permission(Permissions.USERS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    roles = await UserRepository.list_roles(db, user.role == "SUPER_ADMIN")
    return api_response(
        data=[{"id": r.id, "name": r.name, "description": r.description} for r in roles]
    )


@router.patch("/{user_id}/role")
async def update_user_role(
    user_id: int,
    body: UpdateUserRoleInput,
    user: AuthUser = Depends(require_permission(Permissions.USERS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    updated = await UserService.update_role(db, user.id, user_id, body.roleId)
    return api_response(data=updated, message="User role updated successfully")


@router.get("")
async def list_users(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    search: str | None = None,
    _user: AuthUser = Depends(require_permission(Permissions.USERS_READ)),
    db: AsyncSession = Depends(get_db),
):
    items, total = await UserService.list_users(db, page, limit, search)
    return paginated_response(items, page, limit, total, "Users retrieved successfully")
