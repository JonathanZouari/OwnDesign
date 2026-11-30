"""Deployment hardening of the API: the ENVIRONMENT setting and response caching.

In production the interactive docs and the OpenAPI schema are not served. Every API response carries
`Cache-Control: no-store`, because responses include signed image links and private project data.
These tests build the app with a chosen environment; none of them talks to Supabase.
"""

import importlib
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

DOC_PATHS = ("/docs", "/redoc", "/openapi.json")


@pytest.fixture
def build_app(monkeypatch):
    """Returns a function that builds a fresh app for an ENVIRONMENT value, and restores the module afterwards."""
    import app.db
    import app.main

    if not (os.getenv("SUPABASE_URL") or Path(".env").exists()):
        # Only the settings object is needed; no request in this file reaches Supabase.
        monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
        monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
        monkeypatch.setenv("SUPABASE_SECRET_KEY", "test")

    def build(environment: str | None):
        if environment is None:
            monkeypatch.delenv("ENVIRONMENT", raising=False)
        else:
            monkeypatch.setenv("ENVIRONMENT", environment)
        app.db.settings.cache_clear()
        return importlib.reload(app.main).app

    yield build
    monkeypatch.undo()
    app.db.settings.cache_clear()
    importlib.reload(app.main)


@pytest.mark.parametrize("path", DOC_PATHS)
def test_production_hides_the_docs_and_schema(build_app, path):
    client = TestClient(build_app("production"))
    assert client.get(path).status_code == 404


@pytest.mark.parametrize("environment", [None, "development"])
@pytest.mark.parametrize("path", DOC_PATHS)
def test_development_keeps_the_docs(build_app, environment, path):
    client = TestClient(build_app(environment))
    assert client.get(path).status_code == 200


@pytest.mark.parametrize("value", ["prod", "Production", "", " production"])
def test_an_unknown_environment_refuses_to_start(build_app, value):
    # A typo must not silently fall back to development and expose the docs.
    with pytest.raises(ValidationError):
        build_app(value)


def test_production_still_serves_the_api(build_app):
    client = TestClient(build_app("production"))
    assert client.get("/health").json()["data"] == {"status": "ok"}


@pytest.mark.parametrize("environment", ["development", "production"])
def test_api_responses_are_never_cached(build_app, environment):
    client = TestClient(build_app(environment))
    responses = [
        client.get("/health"),
        client.get("/v1/projects"),  # 401 without a session: error responses are covered too
        client.post("/v1/projects", content=b"{not json", headers={"Content-Type": "application/json"}),  # 422
        client.get("/v1/no-such-route"),  # 404
    ]
    assert [r.status_code for r in responses] == [200, 401, 422, 404]
    for response in responses:
        assert response.headers["cache-control"] == "no-store"


def test_cors_preflight_is_not_cached_by_proxies(build_app, monkeypatch):
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://site.example.com")
    client = TestClient(build_app("production"))
    response = client.options(
        "/v1/projects", headers={"Origin": "https://site.example.com", "Access-Control-Request-Method": "GET"}
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "https://site.example.com"
    assert response.headers["cache-control"] == "no-store"


def test_no_store_is_set_once(build_app):
    client = TestClient(build_app("development"))
    assert client.get("/health").headers.get_list("cache-control") == ["no-store"]
