from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi.util import get_remote_address

from app.api.v1.analytics import dashboard_router, notifications_router, reports_router
from app.api.v1.auth import router as auth_router
from app.api.v1.categories import router as categories_router
from app.api.v1.health import router as health_router
from app.api.v1.inventory import router as inventory_router
from app.api.v1.partners import customers_router, suppliers_router
from app.api.v1.products import router as products_router
from app.api.v1.purchase_orders import router as purchase_orders_router
from app.api.v1.sales_orders import router as sales_orders_router
from app.api.v1.users import router as users_router
from app.api.v1.warehouses import router as warehouses_router
from app.core.config import settings
from app.core.exceptions import (
    AppError,
    app_error_handler,
    unhandled_error_handler,
    validation_error_handler,
)


limiter = Limiter(key_func=get_remote_address, default_limits=["120/minute"])


def create_app() -> FastAPI:
    app = FastAPI(
        title="FlowStock Inventory Management API (FastAPI)",
        version="1.0.0",
        docs_url="/api/v1/docs",
        redoc_url="/api/v1/redoc",
        openapi_url="/api/v1/openapi.json",
    )
    app.state.limiter = limiter
    app.add_middleware(SlowAPIMiddleware)
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)  # type: ignore[arg-type]

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=r"https://.*\.vercel\.app",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.add_exception_handler(AppError, app_error_handler)  # type: ignore[arg-type]
    app.add_exception_handler(RequestValidationError, validation_error_handler)  # type: ignore[arg-type]
    app.add_exception_handler(Exception, unhandled_error_handler)

    routers = [
        health_router,
        auth_router,
        users_router,
        categories_router,
        products_router,
        inventory_router,
        warehouses_router,
        suppliers_router,
        customers_router,
        purchase_orders_router,
        sales_orders_router,
        notifications_router,
        dashboard_router,
        reports_router,
    ]

    for prefix in ("/api", "/api/v1"):
        for r in routers:
            app.include_router(r, prefix=prefix)

    return app


app = create_app()
