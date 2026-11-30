"""Smoke test of a deployed environment on Railway.

Skipped unless DEPLOY_SITE_URL (the frontend) and DEPLOY_API_URL (the backend) are set, for example:

    DEPLOY_SITE_URL=https://frontend-dev.up.railway.app DEPLOY_API_URL=https://backend-dev.up.railway.app \
        uv run pytest tests/test_deployed.py

Set DEPLOY_ENV=production to expect the API docs to be hidden. Only reads; nothing is created.
"""

import os

import httpx
import pytest

SITE = os.getenv("DEPLOY_SITE_URL", "").rstrip("/")
API = os.getenv("DEPLOY_API_URL", "").rstrip("/")
PRODUCTION = os.getenv("DEPLOY_ENV") == "production"
FOREIGN_ORIGIN = "https://not-our-site.example.com"

pytestmark = pytest.mark.skipif(not (SITE and API), reason="DEPLOY_SITE_URL and DEPLOY_API_URL are not set")


@pytest.fixture(scope="module")
def http():
    with httpx.Client(timeout=30, follow_redirects=False) as client:
        yield client


def test_api_health(http):
    response = http.get(f"{API}/health")
    assert response.status_code == 200
    assert response.json()["data"] == {"status": "ok"}
    assert response.headers["cache-control"] == "no-store"


def test_cors_allows_the_site(http):
    response = http.options(f"{API}/v1/projects", headers={"Origin": SITE, "Access-Control-Request-Method": "GET"})
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == SITE


def test_cors_refuses_a_foreign_origin(http):
    preflight = http.options(f"{API}/v1/projects", headers={"Origin": FOREIGN_ORIGIN, "Access-Control-Request-Method": "GET"})
    assert "access-control-allow-origin" not in preflight.headers
    simple = http.get(f"{API}/health", headers={"Origin": FOREIGN_ORIGIN})
    assert "access-control-allow-origin" not in simple.headers


def test_site_serves_pages_with_security_headers(http):
    response = http.get(f"{SITE}/")
    assert response.status_code == 200
    csp = response.headers["content-security-policy"]
    assert "script-src 'self'" in csp and "frame-ancestors 'none'" in csp
    assert API in csp  # connect-src names the API of this environment
    assert response.headers["strict-transport-security"].startswith("max-age=")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert "server" not in response.headers or "caddy" not in response.headers["server"].lower()


def test_config_holds_only_browser_safe_values(http):
    response = http.get(f"{SITE}/js/config.js")
    assert response.status_code == 200
    assert "no-store" in response.headers["cache-control"]
    body = response.text
    assert "sb_publishable_" in body
    assert "sb_secret_" not in body
    assert "eyJ" not in body
    assert f'apiUrl: "{API}"' in body


def test_tests_and_tooling_are_not_served(http):
    for path in ("/js/config.example.js", "/package.json", "/Caddyfile", "/docker-entrypoint.sh", "/tests/plan.test.js"):
        assert http.get(f"{SITE}{path}").status_code == 404, path


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json"])
def test_api_docs_match_the_environment(http, path):
    status = http.get(f"{API}{path}").status_code
    assert status == (404 if PRODUCTION else 200), f"{path} answered {status} (DEPLOY_ENV={os.getenv('DEPLOY_ENV')!r})"
