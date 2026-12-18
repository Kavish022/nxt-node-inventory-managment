from typing import Annotated
from pydantic import BaseModel, BeforeValidator, EmailStr, Field
from pydantic_extra_types.phone_numbers import PhoneNumber


def _blank_to_none(value: str | None) -> str | None:
    if isinstance(value, str) and not value.strip():
        return None
    return value.strip() if isinstance(value, str) else value


OptionalShortText = Annotated[str | None, BeforeValidator(_blank_to_none), Field(default=None, min_length=2, max_length=120)]
OptionalPhone = Annotated[PhoneNumber | None, BeforeValidator(_blank_to_none)]


class UpdateProfileInput(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    avatarUrl: str | None = Field(default=None, max_length=500)
    phone: OptionalPhone = None
    jobTitle: OptionalShortText = None
    department: OptionalShortText = None


class LoginInput(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)


class RegisterInput(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=100)


class ChangePasswordInput(BaseModel):
    currentPassword: str = Field(min_length=1)
    newPassword: str = Field(min_length=8, max_length=100)


class UpdateUserRoleInput(BaseModel):
    roleId: int = Field(gt=0)
