"""Auth endpoints — register, login, logout, profile."""

import logging

from fastapi import APIRouter, Depends, HTTPException
try:
    from supabase_auth.errors import AuthApiError
except ModuleNotFoundError:
    from gotrue.errors import AuthApiError  # type: ignore[no-redef]
from pydantic import BaseModel, EmailStr

from api.dependencies import get_current_user
from db.client import get_anon_client, get_service_client

router = APIRouter(prefix="/auth", tags=["Auth"])
logger = logging.getLogger("lilyflashcard.auth")


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ProfileUpdateRequest(BaseModel):
    class_: str | None = None
    stream: str | None = None
    weak_areas: list[str] | None = None
    subjects: list[str] | None = None
    onboarding_complete: bool | None = None


@router.post(
    "/register",
    summary="Register a new account",
    responses={
        200: {"description": "Account created — no email confirmation required."},
        400: {"description": "Email already in use or invalid password."},
    },
)
async def register(body: RegisterRequest):
    try:
        result = get_service_client().auth.admin.create_user(
            {
                "email": body.email,
                "password": body.password,
                "email_confirm": True,
            }
        )
    except AuthApiError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if result.user is None:
        raise HTTPException(status_code=400, detail="Registration failed.")
    logger.info(f"New user registered: {result.user.id}")
    return {"user_id": result.user.id, "email": result.user.email}


@router.post(
    "/login",
    summary="Log in and receive a JWT",
    responses={
        200: {"description": "Returns access_token for use in Authorization header."},
        401: {"description": "Invalid credentials."},
    },
)
async def login(body: LoginRequest):
    try:
        result = get_anon_client().auth.sign_in_with_password(
            {"email": body.email, "password": body.password}
        )
    except AuthApiError:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    return {
        "access_token": result.session.access_token,
        "token_type": "bearer",
        "user_id": result.user.id,
    }


@router.post("/logout", summary="Invalidate the current session")
async def logout(user_id: str = Depends(get_current_user)):
    try:
        get_anon_client().auth.sign_out()
    except Exception:
        pass
    return {"message": "Logged out successfully."}


@router.get("/me", summary="Get your profile")
async def me(user_id: str = Depends(get_current_user)):
    result = (
        get_service_client()
        .table("profiles")
        .select("*")
        .eq("id", user_id)
        .maybe_single()
        .execute()
    )
    if not (result and result.data):
        raise HTTPException(status_code=404, detail="Profile not found.")
    return result.data


@router.patch("/me", summary="Update your profile (class, stream, weak areas)")
async def update_profile(
    body: ProfileUpdateRequest,
    user_id: str = Depends(get_current_user),
):
    updates: dict = {}
    if body.class_ is not None:
        updates["class"] = body.class_
    if body.stream is not None:
        updates["stream"] = body.stream
    if body.weak_areas is not None:
        updates["weak_areas"] = body.weak_areas
    if body.subjects is not None:
        updates["subjects"] = body.subjects
    if body.onboarding_complete is not None:
        updates["onboarding_complete"] = body.onboarding_complete

    if not updates:
        raise HTTPException(status_code=400, detail="No fields provided to update.")

    result = (
        get_service_client()
        .table("profiles")
        .update(updates)
        .eq("id", user_id)
        .execute()
    )
    return result.data[0] if result.data else {"message": "Updated."}
