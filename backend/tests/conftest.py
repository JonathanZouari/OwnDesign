"""Shared fixtures for tests that talk to the real Supabase project configured in backend/.env.

Every user and studio a test creates is deleted again at the end of the session. A session deletes only its
own accounts (their addresses carry this session's tag) and accounts older than STALE_AFTER, left behind by a
run that crashed. Other runs against the same project are never touched.
"""

import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest

needs_supabase = pytest.mark.skipif(
    not (os.getenv("SUPABASE_URL") or Path(".env").exists()),
    reason="Supabase is not configured (backend/.env missing)",
)

TEST_EMAIL_DOMAIN = "owndesign-test.example.com"


@pytest.fixture(scope="session")
def api():
    from fastapi.testclient import TestClient

    from app.main import app

    return TestClient(app)


@pytest.fixture(scope="session")
def admin():
    """A service client of its own, so nothing a test does can affect the app's client."""
    from supabase import create_client

    from app.db import settings

    return create_client(settings().supabase_url, settings().supabase_secret_key)


RUN_TAG = uuid.uuid4().hex[:8]  # identifies the accounts of this session
STALE_AFTER = timedelta(hours=6)  # longer than any suite run; older accounts come from a crashed run


def unique_email(prefix: str) -> str:
    return f"{prefix}-{RUN_TAG}-{uuid.uuid4().hex[:6]}@{TEST_EMAIL_DOMAIN}"


def _created(user) -> datetime:
    value = user.created_at
    if isinstance(value, str):
        value = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _is_ours_or_stale(user, now: datetime) -> bool:
    email = user.email or ""
    if not email.endswith(f"@{TEST_EMAIL_DOMAIN}"):
        return False
    return f"-{RUN_TAG}-" in email or now - _created(user) > STALE_AFTER


@pytest.fixture(scope="session")
def make_user(admin):
    from supabase import create_client

    from app.db import settings

    def make(prefix: str) -> SimpleNamespace:
        email = unique_email(prefix)
        password = uuid.uuid4().hex + "Aa1!"
        user = admin.auth.admin.create_user({"email": email, "password": password, "email_confirm": True}).user
        signed_in = create_client(settings().supabase_url, settings().supabase_publishable_key)
        token = signed_in.auth.sign_in_with_password({"email": email, "password": password}).session.access_token
        return SimpleNamespace(id=user.id, email=email, password=password, token=token, headers={"Authorization": f"Bearer {token}"})

    yield make

    # Removes this session's accounts, including the ones created through the browser sign-up form.
    now = datetime.now(timezone.utc)
    users = [user for user in admin.auth.admin.list_users(per_page=1000) if _is_ours_or_stale(user, now)]
    user_ids = [user.id for user in users]
    if user_ids:
        owned = admin.table("studio_memberships").select("studio_id").in_("user_id", user_ids).execute().data
        if owned:
            admin.table("studios").delete().in_("id", [row["studio_id"] for row in owned]).execute()
    for user_id in user_ids:
        admin.auth.admin.delete_user(user_id)
