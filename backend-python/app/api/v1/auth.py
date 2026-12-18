import secrets
from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.response import api_response
from app.core.security import (
    AuthUser,
    CSRF_COOKIE,
    REFRESH_COOKIE,
    clear_auth_cookies,
    get_current_user,
    set_auth_cookies,
)
from app.schemas.auth import ChangePasswordInput, LoginInput, RegisterInput
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.get("/options")
async def auth_options():
    return api_response(
        data={
            "registrationEnabled": settings.ALLOW_PUBLIC_REGISTER,
            "passwordRecoveryEnabled": False,
        }
    )


@router.get("/csrf")
async def get_csrf():
    token = secrets.token_hex(32)
    res = api_response(data={"csrfToken": token})
    is_prod = settings.NODE_ENV == "production"
    res.set_cookie(
        CSRF_COOKIE,
        token,
        httponly=True,
        secure=is_prod,
        samesite="none" if is_prod else "lax",
        path="/",
    )
    return res


@router.post("/register")
async def register(body: RegisterInput, db: AsyncSession = Depends(get_db)):
    result = await AuthService.register(db, body)
    res = api_response(data=result, message="Registration successful", status_code=201)
    set_auth_cookies(res, result["tokens"]["accessToken"], result["tokens"]["refreshToken"])
    return res


@router.post("/login")
async def login(body: LoginInput, db: AsyncSession = Depends(get_db)):
    result = await AuthService.login(db, body)
    res = api_response(data=result, message="Login successful")
    set_auth_cookies(res, result["tokens"]["accessToken"], result["tokens"]["refreshToken"])
    return res


@router.post("/refresh")
async def refresh(request: Request, db: AsyncSession = Depends(get_db)):
    token = request.cookies.get(REFRESH_COOKIE, "")
    result = await AuthService.refresh(db, token)
    res = api_response(data=result, message="Token refreshed")
    set_auth_cookies(res, result["tokens"]["accessToken"], result["tokens"]["refreshToken"])
    return res


@router.post("/logout")
async def logout(request: Request, db: AsyncSession = Depends(get_db)):
    token = request.cookies.get(REFRESH_COOKIE)
    await AuthService.logout(db, token)
    res = api_response(data=None, message="Logged out successfully")
    clear_auth_cookies(res)
    return res


@router.get("/me")
async def me(user: AuthUser = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    profile = await AuthService.get_current_user_profile(db, user.id)
    return api_response(data=profile)


@router.post("/change-password")
async def change_password(
    body: ChangePasswordInput,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await AuthService.change_password(db, user.id, body)
    res = api_response(data=None, message="Password changed successfully")
    clear_auth_cookies(res)
    return res
