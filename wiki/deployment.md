# Deployment

This repository's Railway project is `owndesign`, with two environments (see Status).
The settings below were first used in the upstream owner's project `atelier`. Sources: `frontend/Caddyfile`,
`frontend/Dockerfile`, `frontend/.dockerignore`, `backend/.python-version`, commits `39f968f`, `c67280b`.
Ids, keys and Supabase references are not recorded here; they are in the Railway dashboard.

**Retired (2026-11-30):** the owner had this fork's Railway project and Supabase project deleted. Nothing is deployed;
the URLs below and in `supabase/config.toml` are dead. The status section is history.

## Status of `owndesign` (2026-11-30)

All four instances deployed successfully from GitHub, each with a branch trigger (`dev` or `main`). From
outside: frontend 200 with the security headers, build files 404, backend `/health` 200, CORS limited to the
same environment's frontend. The frontend builds from the Dockerfile although the builder field reads `RAILPACK`.

The owner entered the backend variables. In both environments `config.js` now carries the Supabase values and a
public database read through the backend works. A leading space in `SUPABASE_URL` had caused a 500 on `dev` while
`/health` stayed green. Registration, sign-in and OpenAI calls are unchecked.

This fork's two environments share its own Supabase project, `owndesign-dev` (2026-11-30).

## Layout

| Environment | Git branch | Services |
|---|---|---|
| `dev` | `dev` | `backend`, `frontend` |
| `production` | `main` | `backend`, `frontend` |

A push to a branch redeploys that environment's services, each only when files under its own folder
change (watch patterns `/backend/**` and `/frontend/**`). Deploys come from GitHub only; `railway up` is not used.
All four instances run in Railway's EU West region, one replica each, next to the Supabase project.

Both environments use the same Supabase project for now ([decisions](decisions.md)), so `production`
is not isolated from `dev` and is not open to real users ([open-items](open-items.md)).

## Backend service

- Root directory `/backend`, built by Railpack from `pyproject.toml` and `uv.lock` (`uv sync --locked --no-dev`).
  `backend/.python-version` pins Python 3.13.
- Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
- Health check: `GET /health`, timeout 120 s. Restart on failure, at most 10 times.
- Variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `OPENAI_API_KEY`,
  `OPENAI_MODEL`, and `ALLOWED_ORIGINS`, which is a reference to the same environment's frontend domain
  (`https://${{frontend.RAILWAY_PUBLIC_DOMAIN}}`).

## Frontend service

- Root directory `/frontend`, built from `frontend/Dockerfile`: Caddy 2.11.9, pinned by tag and digest.
  The image holds only `*.html`, `css`, `img`, `js`, `vendor`; `.dockerignore` is an allow-list. A new
  top-level site folder must be added to both files.
- `js/config.js` is git-ignored and is not in the image. Caddy answers `/js/config.js` itself from the
  variables `API_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, read when Caddy starts, so a changed
  variable needs a redeploy. All three are public values. An unset one becomes an empty string and the
  health check still passes.
- `API_URL` is a reference to the same environment's backend domain; the two Supabase variables are
  references to the backend's public ones. The frontend never references the secret key or the OpenAI key.
- Headers on every response: `Content-Security-Policy: frame-ancestors 'none'`, `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Strict-Transport-Security`, `Permissions-Policy`.
  Static files are sent with `Cache-Control: no-cache` (no build step, so file names carry no version) and
  are compressed. Dotfiles and anything outside the copied folders return 404.
- Health check: `GET /`, timeout 60 s.

## Settings live in Railway, not in the repository

Railway refused a config-as-code path for these services ("Config as Code is deprecated", it points to
`.railway/railway.ts`), so the start command, health checks, watch patterns, region and restart policy are
set on the service instances. `railway.json` files were written, found unread, and removed (`c67280b`).

## Rules

- Secrets are typed into the Railway dashboard by the owner. Claude does not read, list or print service
  variables (`railway variables`, `railway run` and `railway shell` are not used).
- Each environment has its own Supabase secret key and the OpenAI key is a dedicated one with a spend
  limit, so each can be revoked alone.
- Pull-request environments stay off: the repository is public and they would run a pull request's code
  with the service key.
- "Wait for CI" is off while the CI `backend` job is red ([open-items](open-items.md)).

## Roll back

In the Railway dashboard, open the service, pick the last good deployment and redeploy it; or revert the
commit on the branch and push.
