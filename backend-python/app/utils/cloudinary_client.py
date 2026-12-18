import cloudinary
import cloudinary.uploader
from fastapi.concurrency import run_in_threadpool
from app.core.config import settings
from app.core.exceptions import BadRequestError


def _configure_cloudinary() -> None:
    if not (
        settings.CLOUDINARY_CLOUD_NAME
        and settings.CLOUDINARY_API_KEY
        and settings.CLOUDINARY_API_SECRET
    ):
        raise BadRequestError("Cloudinary is not configured on the server.")

    cloudinary.config(
        cloud_name=settings.CLOUDINARY_CLOUD_NAME,
        api_key=settings.CLOUDINARY_API_KEY,
        api_secret=settings.CLOUDINARY_API_SECRET,
        secure=True,
    )


def _upload_sync(file_bytes: bytes, folder: str, public_id: str) -> str:
    _configure_cloudinary()
    result = cloudinary.uploader.upload(
        file_bytes,
        folder=folder,
        public_id=public_id,
        overwrite=True,
        resource_type="image",
        transformation=[
            {"width": 256, "height": 256, "crop": "fill", "gravity": "face"},
            {"quality": "auto", "fetch_format": "auto"},
        ],
    )
    return result["secure_url"]


async def upload_avatar_to_cloudinary(file_bytes: bytes, user_id: int) -> str:
    # Run blocking Cloudinary HTTP upload in a threadpool so FastAPI stays async
    return await run_in_threadpool(
        _upload_sync,
        file_bytes,
        "flowstock/avatars",
        f"user-{user_id}",
    )