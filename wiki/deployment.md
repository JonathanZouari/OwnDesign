# Deployment (Railway)

Sources: `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/Caddyfile`, `frontend/deploy/entrypoint.sh`,
`backend/tests/test_deployment.py`, `supabase/config.toml`.

One Railway project, `owndesign`, with two environments and two services in each. Set up on 2026-11-30 with
the Railway CLI.

| Environment | Branch | Frontend | Backend |
|---|---|---|---|
| `production` | `main` | <https://frontend-production-c2a338be.up.railway.app> | <https://backend-production-e830d8a4.up.railway.app> |
| `dev` | `dev` | <https://frontend-dev-36972bf8.up.railway.app> | <https://backend-dev-4e2b73f9.up.railway.app> |

A push to a branch redeploys, in that branch's environment, the services whose files changed.

## Services

| Service | Root directory | Watch pattern | Healthcheck | Image |
|---|---|---|---|---|
| `backend` | `/backend` | `/backend/**` | `/health` | Python 3.13 slim, `uv sync --frozen --no-dev`, uvicorn on `$PORT`, non-root |
| `frontend` | `/frontend` | `/frontend/**` | `/healthz` | Caddy, static files on `$PORT`, `Cache-Control: no-cache`, non-root |

Each image comes from the Dockerfile in the service's root directory. A new asset directory in `frontend/`
must be added to the `COPY` list in `frontend/Dockerfile` (a test fails until it is).

## Variables (names only; values live in Railway)

- `backend`: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`,
  `ALLOWED_ORIGINS=https://${{frontend.RAILWAY_PUBLIC_DOMAIN}}`. `OPENAI_API_KEY` (set in both environments on
  2026-11-30). Optional: `OPENAI_MODEL`.
- `frontend`: `API_URL=https://${{backend.RAILWAY_PUBLIC_DOMAIN}}`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`.

`frontend/js/config.js` is git-ignored. In a container, `entrypoint.sh` writes it at start from the three
frontend variables and refuses to start if one is missing or malformed, or if the key is a secret or
`service_role` key.

## Supabase

Both environments, and local development, use **one** Supabase project. The password reset links of both
frontends are in `additional_redirect_urls` (`supabase/config.toml`, pushed 2026-11-30). `site_url` is still
`localhost`.

## Check a deployment

```sh
cd backend
DEPLOY_FRONTEND_URL=https://... DEPLOY_API_URL=https://... uv run pytest tests/test_deployment.py
```

It needs `backend/.env`, creates throw-away users and removes them. Without the two variables it is skipped.

## Pitfalls met during setup

- Connecting a repository to a service in the `dev` environment also connected it in `production`, which had no
  source of its own yet, so `production` deployed branch `dev` until its branch was set with
  `railway environment edit -e production`.
- A JSON patch for `railway environment edit` needs service ids, not names; the dot-path form with service
  names reported "No changes to apply".
- Railway's GitHub app must have access to the repository; without it the CLI answers `Not Authorized`.
- Adding a variable in the dashboard stages it until **Deploy** is pressed. A staged `OPENAI_API_KEY` on the
  `frontend` service was found and discarded: only the backend holds secrets.
- A deployment shows `SKIPPED` when a push changed none of the service's watched files.
- The account is on the trial plan (time and credit limited).
