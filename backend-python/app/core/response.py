from datetime import datetime, timezone
from decimal import Decimal
from typing import Any
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse


def api_response(
    data: Any = None,
    message: str = "Success",
    status_code: int = 200,
) -> JSONResponse:
    payload = {
        "success": 200 <= status_code < 400,
        "statusCode": status_code,
        "message": message,
        "data": jsonable_encoder(data, custom_encoder={Decimal: lambda v: str(v)}),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    return JSONResponse(status_code=status_code, content=payload)


def paginated_response(
    items: list[Any],
    page: int,
    limit: int,
    total_items: int,
    message: str = "Success",
) -> JSONResponse:
    total_pages = (total_items + limit - 1) // limit if limit > 0 else 1
    return api_response(
        message=message,
        data={
            "items": items,
            "pagination": {
                "page": page,
                "limit": limit,
                "totalItems": total_items,
                "totalPages": max(total_pages, 1),
            },
        },
    )
