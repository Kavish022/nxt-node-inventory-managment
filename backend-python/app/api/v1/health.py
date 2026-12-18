import time
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.response import api_response

router = APIRouter(prefix="/health", tags=["Health"])
_START_TIME = time.monotonic()


@router.get("")
async def health_check(db: AsyncSession = Depends(get_db)):
    start = time.monotonic()
    db_status = "healthy"
    try:
        await db.execute(text("SELECT 1"))
    except Exception as exc:
        db_status = f"unhealthy: {exc}"

    return api_response(
        message="Backend service is up and running",
        data={
            "status": "UP" if db_status == "healthy" else "DEGRADED",
            "database": db_status,
            "uptimeSeconds": int(time.monotonic() - _START_TIME),
            "responseTimeMs": int((time.monotonic() - start) * 1000),
            "environment": settings.NODE_ENV,
        },
    )
