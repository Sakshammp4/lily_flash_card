"""Supabase client singletons — anon key for auth, service role for DB ops."""

import os
import threading

from dotenv import load_dotenv
from supabase import Client, create_client

load_dotenv()

_anon_client: Client | None = None
_service_client: Client | None = None
_lock = threading.Lock()


def get_anon_client() -> Client:
    """Returns the shared anon-key client (used for auth flows)."""
    global _anon_client
    if _anon_client is None:
        with _lock:
            if _anon_client is None:
                url = os.environ["SUPABASE_URL"]
                key = os.environ["SUPABASE_ANON_KEY"]
                _anon_client = create_client(url, key)
    return _anon_client


def get_service_client() -> Client:
    """Returns the shared service-role client (bypasses RLS — server-side only)."""
    global _service_client
    if _service_client is None:
        with _lock:
            if _service_client is None:
                url = os.environ["SUPABASE_URL"]
                key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
                _service_client = create_client(url, key)
    return _service_client
