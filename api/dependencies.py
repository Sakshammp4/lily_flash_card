"""FastAPI dependencies — JWT verification, current-user extraction."""

from fastapi import Header, HTTPException
from supabase_auth.errors import AuthApiError

from db.client import get_anon_client


async def get_current_user(authorization: str = Header(...)) -> str:
    """
    Verify a Bearer JWT from the Authorization header.
    Returns the user's UUID on success; raises 401 on failure.
    """
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authorization header must be 'Bearer <token>'.")
    token = authorization[7:]
    try:
        response = get_anon_client().auth.get_user(token)
        return response.user.id
    except AuthApiError:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")


async def get_optional_user(authorization: str | None = Header(default=None)) -> str | None:
    """
    Same as get_current_user but returns None instead of 401 when no token is provided.
    Used on /upload so unauthenticated users still get a deck (just not persisted).
    """
    if authorization is None:
        return None
    return await get_current_user(authorization)
