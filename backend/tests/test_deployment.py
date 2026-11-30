"""Smoke and browser test of a deployed environment.

Skipped unless both addresses are given:

    DEPLOY_FRONTEND_URL=https://... DEPLOY_API_URL=https://... uv run pytest tests/test_deployment.py

The browser journey registers one throw-away account on the deployed site and deletes it afterwards
(its project and plan versions go with it; append-only audit events remain, without an actor).
backend/.env must therefore point at the same Supabase project as the deployment.
"""

import base64
import json
import os
import re
from urllib.parse import urlsplit

import httpx
import pytest

from tests.conftest import needs_supabase, unique_email
from tests.test_e2e import _place_sofa

SITE = os.getenv("DEPLOY_FRONTEND_URL", "").rstrip("/")
API = os.getenv("DEPLOY_API_URL", "").rstrip("/")
PASSWORD = "e2e-Password-123"
REMOTE_TIMEOUT_MS = 30_000
BROWSER_POLICY_ERROR = re.compile(r"CORS|Cross-Origin|Content Security Policy|Refused to ", re.IGNORECASE)

pytestmark = pytest.mark.skipif(not (SITE and API), reason="set DEPLOY_FRONTEND_URL and DEPLOY_API_URL to test a deployment")


def _origin(url: str) -> str:
    parts = urlsplit(url)
    return f"{parts.scheme}://{parts.netloc}"


@pytest.fixture(scope="module")
def web():
    with httpx.Client(timeout=30) as client:
        yield client


def _config_value(source: str, name: str) -> str:
    found = re.search(rf'{name}:\s*"([^"]*)"', source)
    assert found, f"config.js has no {name}"
    return found.group(1)


def _jwt_role(key: str) -> str | None:
    if key.count(".") != 2:
        return None
    payload = key.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))).get("role")


def test_api_is_healthy(web):
    response = web.get(f"{API}/health")
    assert response.status_code == 200
    assert response.json()["data"] == {"status": "ok"}


def test_frontend_is_healthy(web):
    assert web.get(f"{SITE}/healthz").status_code == 200


@pytest.mark.parametrize("path", ["/", "/editor.html", "/js/api.js", "/css/app.css", "/vendor/pdfjs-5.7.284/pdf.min.mjs"])
def test_site_files_are_served(web, path):
    assert web.get(f"{SITE}{path}").status_code == 200


def test_config_points_at_the_api_and_holds_no_server_key(web):
    response = web.get(f"{SITE}/js/config.js")
    assert response.status_code == 200
    assert _config_value(response.text, "apiUrl") == API
    # Only booleans are asserted, so a leaked key never reaches the test output.
    has_secret_key = "sb_secret_" in response.text
    has_service_role = "service_role" in response.text
    key_is_service_role = _jwt_role(_config_value(response.text, "supabasePublishableKey")) == "service_role"
    assert not has_secret_key, "config.js contains a Supabase secret key"
    assert not has_service_role, "config.js mentions service_role"
    assert not key_is_service_role, "config.js carries a service_role JWT"


@pytest.mark.parametrize(
    "path",
    [
        "/tests/plan.test.js",
        "/package.json",
        "/Dockerfile",
        "/Caddyfile",
        "/deploy/entrypoint.sh",
        "/.env",
        "/.dockerignore",
        "/js/config.example.js",
    ],
)
def test_files_the_site_does_not_need_are_not_served(web, path):
    assert web.get(f"{SITE}{path}").status_code == 404


@pytest.mark.parametrize("path", ["/", "/index.html", "/js/config.js", "/js/api.js"])
def test_responses_must_be_revalidated_and_are_not_sniffed(web, path):
    headers = web.get(f"{SITE}{path}").headers
    if headers.get("server", "").startswith("SimpleHTTP"):
        pytest.skip("a plain http.server stands in for the web server: it sets no headers")
    assert headers.get("cache-control") == "no-cache"
    assert headers.get("x-content-type-options") == "nosniff"


def _preflight(web, origin: str) -> httpx.Response:
    return web.options(
        f"{API}/v1/projects",
        headers={"Origin": origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type"},
    )


def test_cors_allows_the_frontend(web):
    response = _preflight(web, _origin(SITE))
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == _origin(SITE)


@pytest.mark.parametrize("origin", ["https://evil.example", "null", f"{_origin(SITE)}.evil.example"])
def test_cors_refuses_other_origins(web, origin):
    assert "access-control-allow-origin" not in _preflight(web, origin).headers


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer not-a-token"}, {"Authorization": "Basic dXNlcjpwdw=="}])
def test_protected_endpoint_requires_a_session(web, headers):
    assert web.get(f"{API}/v1/projects", headers=headers).status_code == 401


@pytest.fixture
def throwaway_email(admin, web):
    """An address for the browser to register; whatever account it creates is deleted afterwards."""
    from app.db import settings

    deployed = _config_value(web.get(f"{SITE}/js/config.js").text, "supabaseUrl")
    # Checked before anything is created: with another project the account could not be removed.
    if deployed.rstrip("/") != settings().supabase_url.rstrip("/"):
        pytest.fail("The deployment uses another Supabase project than backend/.env, so test data could not be cleaned up")
    email = unique_email("deploy-client")

    def created():
        page_number = 1
        while users := admin.auth.admin.list_users(page=page_number, per_page=1000):
            yield from (user for user in users if user.email == email)
            page_number += 1

    yield email

    for user in list(created()):
        admin.auth.admin.delete_user(user.id)
    assert not list(created()), "the throw-away account was not removed"


@needs_supabase
def test_guest_builds_a_plan_registers_and_it_persists(web, page, throwaway_email):
    problems: list[str] = []
    page.on("pageerror", lambda error: problems.append(f"page error: {error}"))
    page.on(
        "console",
        lambda message: problems.append(message.text) if BROWSER_POLICY_ERROR.search(message.text) else None,
    )
    page.set_default_timeout(REMOTE_TIMEOUT_MS)
    walls = page.locator("#canvas [data-kind=walls]")
    furniture = page.locator("#canvas [data-kind=furniture]")

    # A guest starts from the home page and draws a plan.
    page.goto(f"{SITE}/index.html")
    page.get_by_role("link", name="התחילו לעצב").click()
    page.get_by_label("שם הפרויקט").fill("Deployment check")
    page.get_by_role("button", name="יצירת קנבס דו־ממדי").click()
    page.wait_for_url("**/editor.html")
    walls.first.wait_for(state="attached")
    assert walls.count() == 8
    _place_sofa(page)
    assert furniture.count() == 1

    # Saving asks for an account; after registering, the draft is saved as version 1.
    page.locator("#save").click()
    page.get_by_role("link", name="יצירת חשבון").click()
    page.get_by_label("אימייל").fill(throwaway_email)
    page.get_by_label("סיסמה", exact=True).fill(PASSWORD)
    page.get_by_role("button", name="יצירת חשבון").click()
    page.get_by_label("הערת גרסה (לא חובה)").fill("deployed")
    page.keyboard.press("Enter")
    page.wait_for_url("**/editor.html?project=*")
    page.get_by_text("נשמר · גרסה 1").wait_for()
    project_id = page.url.split("project=")[1]

    # Move the sofa, save, reload: the geometry on screen is the geometry that was saved.
    placed = furniture.first.get_attribute("transform")
    furniture.first.focus()
    page.keyboard.press("ArrowRight")
    page.get_by_text("שינויים שלא נשמרו").wait_for()
    moved = furniture.first.get_attribute("transform")
    assert moved != placed
    page.locator("#save").click()
    page.get_by_role("button", name="שמירת גרסה").click()
    page.get_by_text("נשמר · גרסה 2").wait_for()
    page.reload()
    walls.first.wait_for(state="attached")
    furniture.first.wait_for(state="attached")
    assert (walls.count(), furniture.count()) == (8, 1)
    assert furniture.first.get_attribute("transform") == moved
    assert page.locator(".version").count() == 2

    # The deployed API holds the same two versions.
    from app.db import settings
    from supabase import create_client

    signed_in = create_client(settings().supabase_url, settings().supabase_publishable_key)
    token = signed_in.auth.sign_in_with_password({"email": throwaway_email, "password": PASSWORD}).session.access_token
    headers = {"Authorization": f"Bearer {token}"}
    versions = web.get(f"{API}/v1/projects/{project_id}/versions", headers=headers).json()["data"]
    assert [version["version_no"] for version in versions] == [2, 1]
    latest, first = (
        web.get(f"{API}/v1/projects/{project_id}/versions/{version['id']}", headers=headers).json()["data"]["geometry"]
        for version in versions
    )
    assert latest["furniture"][0]["x"] == first["furniture"][0]["x"] + 10
    assert latest["walls"] == first["walls"]

    assert problems == []
