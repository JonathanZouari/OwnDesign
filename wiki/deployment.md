# Deployment (Railway)

Sources: `backend/Dockerfile`, `backend/railway.json`, `frontend/Dockerfile`, `frontend/Caddyfile`,
`frontend/docker-entrypoint.sh`, `frontend/railway.json`, commits `930fa3b` to `b329f97`.

## Layout

One Railway project, `OwnDesign`, managed with the Railway CLI. Two environments, each with two services built
from this GitHub repository with their Dockerfiles:

| Environment | Git branch | Backend | Frontend |
|---|---|---|---|
| `dev` | `dev` | https://backend-dev-bae1d8cc.up.railway.app | https://frontend-dev-70f1c0b0.up.railway.app |
| `production` | `main` | https://backend-production-9a74911d.up.railway.app | https://frontend-production-67bd8bc1.up.railway.app |

Service root directories are `/backend` and `/frontend`. PR deploys and PR environments are off: the repository
is public, and a fork's pull request must never run with these variables.

**Both environments use the same Supabase project** (user decision, 2026-11-30), so dev and production share users
and data. Until a separate production project exists, production must not hold real customer data
([open-items.md](open-items.md)).

## Services

- **backend:** `python:3.13-slim` with the locked dependencies (`uv sync --frozen --no-dev`), non-root, `uvicorn`
  on `$PORT`, trusting forwarded headers because the container is reachable only through Railway's proxy. Health check `/health`.
- **frontend:** Caddy serving only the pages, `css`, `js`, `img` and `vendor`, non-root. At start,
  `docker-entrypoint.sh` writes `js/config.js` from the service variables and refuses to start if one is missing or
  malformed: origins must be bare `https://` hosts, the key must be `sb_publishable_...` (secret and JWT keys are
  refused). Errors name the variable, never its value. Caddy sends the CSP (built from those validated origins),
  HSTS, `nosniff`, `frame-ancestors 'none'`, and `no-store` on `config.js`. Health check `/`.

Base images are pinned by digest.

## Variables (names only; values never go in the repository)

| Service | Variables |
|---|---|
| backend | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `OPENAI_MODEL`, `OPENAI_API_KEY` (not set yet: empty locally), `ALLOWED_ORIGINS` (that environment's frontend origin only), `ENVIRONMENT` (`development` in dev, `production` in production; production hides `/docs`, `/redoc`, `/openapi.json`) |
| frontend | `API_URL` (that environment's backend), `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` |

The secret key is on the backend only. Variables were set with a script that reads `backend/.env` and passes values
on stdin, printing names only. Never list variables with a command that prints values.

## Settings that live in Railway, not in the repository

Railway rejected a config-file path for `railway.json` ("Config as Code is deprecated"), so the builder, watch
patterns (`backend/**`, `frontend/**`), health checks and restart policy were set on each service directly. The
`railway.json` files record the same values; if one changes, change the service setting too.

## Deploying

- **Automatic deploys do not work yet.** Railway's GitHub app has no access to the repository, so a push creates
  no deployment. Fix: GitHub, Settings, Applications, Railway, Configure, add `OwnDesign`; then re-save each
  service's branch under Settings, Source.
- Until then, deploy the latest commit of the configured branch by hand:

  ```sh
  railway redeploy --service backend  --environment dev --from-source --yes
  railway redeploy --service frontend --environment dev --from-source --yes
  ```

- Production follows `main`, which moves only when the user asks.

## Checking a deployment

```sh
cd backend
DEPLOY_SITE_URL=https://<frontend> DEPLOY_API_URL=https://<backend> uv run pytest tests/test_deployed.py   # add DEPLOY_ENV=production for production
E2E_SITE_URL=https://<frontend> uv run pytest tests/test_e2e.py tests/test_e2e_design.py
```

The browser journeys still create users through the in-process app, so the deployed site must use the Supabase
project in `backend/.env`. See [testing.md](testing.md) for results.

## Supabase auth URLs

The Railway frontends are not yet in the Supabase project's allowed redirect URLs. `supabase config push` showed
that the live project differs from `supabase/config.toml`: email confirmation is **on** in the live project (the
file says off), the redirect list is empty, the minimum password is 6 (file: 8), and `site_url` is a localhost
address. Nothing was pushed; the user is to decide ([open-items.md](open-items.md)).
