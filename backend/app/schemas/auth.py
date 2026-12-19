"""Pydantic schemas for authentication, users, sessions, and workspaces."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=160)
    password: str = Field(min_length=8, max_length=128)
    workspace_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    platform: Literal["web", "android", "api"] = "web"
    device_name: str = Field(default="Browser", max_length=120)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    platform: Literal["web", "android", "api"] = "web"
    device_name: str = Field(default="Browser", max_length=120)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=10)


class UserProfileOut(BaseModel):
    id: str
    email: str
    full_name: str
    theme_preference: str
    focus_profile: str
    language: str
    created_at: datetime


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    theme_preference: Optional[Literal["dark", "light"]] = None
    focus_profile: Optional[
        Literal["Study", "Development", "Company Work", "Research", "Content Creation", "Personal"]
    ] = None
    language: Optional[str] = Field(default=None, min_length=2, max_length=16)


class WorkspaceOut(BaseModel):
    id: str
    name: str
    slug: str
    role: str
    default_ai_provider_id: Optional[str] = None
    default_model_id: Optional[str] = None


class WorkspaceCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)


class TokenBundleOut(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserProfileOut
    workspace: WorkspaceOut


class SessionOut(BaseModel):
    id: str
    platform: str
    device_name: str
    created_at: datetime
    expires_at: datetime
    revoked_at: Optional[datetime] = None
    is_current: bool = False
