# Deployment

**Two separate Railway deployments exist, built independently by different people.** This page
documents both, since neither should be silently discarded; see "Open item" at the end.

## This session's deployment: project `ATELIER`

Sources: `backend/railway.json`, `frontend/railway.json`, `frontend/server.js`,
`frontend/.env.example`, `backend/.env.example`, `README.md`, the Railway project itself
(inspected and configured through the Railway MCP server and CLI).

### Services

Each of `backend/` and `frontend/` is deployed as its own Railway service, each with its root
directory set to that folder.

| Service | Start command | Health check |
|---|---|---|
| backend | `uv run uvicorn app.main:app --host 0.0.0.0 --port $PORT` | `GET /health` |
| frontend | `node server.js` | `GET /` |

The frontend has no server-side logic beyond this: Railway provisions a Node runtime for it
(because of `frontend/package.json`), not Python, so the server is `server.js` — no
dependencies, no `npx` install step. It generates the git-ignored `js/config.js` (from
`API_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`) before serving the directory, so the same
static files serve a different backend and, if needed, a different Supabase project per
environment. An earlier version used `scripts/write-config.sh` with `python3 -m http.server`;
that failed on Railway on two counts — the service's build has no Python at all, and Railway's
Node build for a static-asset folder like this one does not carry a plain shell script into the
final image. `server.js` has neither problem.

### Project (created 2026-11-30)

One Railway project, **ATELIER**, in the `eliafa92-blip` personal workspace
(project id `9ddd9a73-cdc1-4ccb-a8e2-a6eed655f21e`), region `iad`, with two environments, each
holding the two services above:

| Environment | Branch | Backend domain | Frontend domain |
|---|---|---|---|
| `dev` | `dev` | `backend-dev-b3af8e5c.up.railway.app` | `frontend-dev-32121b20.up.railway.app` |
| `production` | `main` | `backend-production-e7caa867.up.railway.app` | `frontend-production-c0323285.up.railway.app` |

Each environment has its **own** Supabase project — `ATELIER-dev` for `dev`, `ATELIER-main` for
`production` — created 2026-11-30 (reversing an earlier decision to share one project), with all
migrations and the `supabase/config.toml` auth settings applied to both. Project refs are not
recorded here, per `CLAUDE.md`'s rule against secrets/keys/refs in the wiki; they live only in
each service's Railway variables (`SUPABASE_URL` there is the project's public API host, not a
secret, and is the only one of the three Supabase variables this session set to a real value).
GitHub is connected to the `eliafa92-blip/OwnDesign` fork (`mine`), the only repository Railway
has access to under this account: `origin` (github.com/JonathanZouari/OwnDesign, the team's
repository) refused a push earlier in this session (403, no write access), so that is not an
option until the user has write access there.

**`production` tracks `main`, and `main` does not have the product catalog feature yet**
(merging `dev` into `main` needs the user to ask for it, per `CLAUDE.md`). Until then,
`production`'s services build whatever is actually on `main` — not a broken deployment, just an
older version.

### Manual setup steps — done vs. still open

Done: the project, both environments, both services in each, the GitHub connection, root
directories, start commands, health checks, public domains, and the two Supabase projects
(migrated and configured). Both environments' real Supabase keys are in, as of 2026-11-30 — took
several rounds, since the user repeatedly copied `ATELIER-main`'s keys into `dev` (same dashboard
tab left open from `production`'s setup), which also dragged `SUPABASE_URL` along with it each
time. Fixed by comparing both environments' `frontend` `js/config.js` (publicly served, not
secret) until they showed two distinct Supabase projects, re-setting `SUPABASE_URL` directly (not
secret, known value) when it drifted, and having the user paste the publishable key into chat for
a side-by-side check before saving — never the secret key, which stayed between the user and the
Supabase/Railway dashboards throughout.

Verified 2026-11-30: `dev` → `/health` 200, `/v1/products` 401 (correctly requires a session).
`production` → `/health` 200, `/v1/products` 404 (correct: `main` doesn't have the feature yet).

**Also found and fixed 2026-11-30: all four services were connected to `main`, not split by
environment.** When GitHub was connected, every service in both `dev` and `production` ended up
tracking branch `main` at the old pre-catalog commit — `dev`'s own services were silently serving
`main`'s code. Fixed for `dev` (`connect-service-source` with `branch: "dev"`, staged to the `dev`
environment, then `accept-deploy`). `production` was left on `main` deliberately — that is its
correct, intended source.

Still open:

1. Confirm auto-deploy on push (default on for a GitHub-connected service; not independently
   verified yet).
2. `auth.site_url`/`additional_redirect_urls` on both Supabase projects are still the local-dev
   values from `supabase/config.toml` (`http://localhost:5500`), not the real Railway frontend
   domains — update via `supabase config push` once the user wants that tightened.

## A separate deployment from another contributor: project `atelier`

The app also runs on Railway under a different project, `atelier`, built independently by
another contributor. Sources: `frontend/Caddyfile`, `frontend/Dockerfile`,
`frontend/.dockerignore`, `backend/.python-version`, commits `39f968f`, `c67280b`. Ids, keys and
Supabase references are not recorded here; they are in that Railway dashboard.

### Layout

| Environment | Git branch | Services |
|---|---|---|
| `dev` | `dev` | `backend`, `frontend` |
| `production` | `main` | `backend`, `frontend` |

A push to a branch redeploys that environment's services, each only when files under its own
folder change (watch patterns `/backend/**` and `/frontend/**`). Deploys come from GitHub only;
`railway up` is not used. All four instances run in Railway's EU West region, one replica each,
next to the Supabase project.

Both environments use the same Supabase project for now ([decisions](decisions.md)), so
`production` is not isolated from `dev` and is not open to real users ([open-items](open-items.md)).

### Backend service

- Root directory `/backend`, built by Railpack from `pyproject.toml` and `uv.lock`
  (`uv sync --locked --no-dev`). `backend/.python-version` pins Python 3.13.
- Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
- Health check: `GET /health`, timeout 120 s. Restart on failure, at most 10 times.
- Variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `OPENAI_API_KEY`,
  `OPENAI_MODEL`, and `ALLOWED_ORIGINS`, which is a reference to the same environment's frontend
  domain (`https://${{frontend.RAILWAY_PUBLIC_DOMAIN}}`).

### Frontend service

- Root directory `/frontend`, built from `frontend/Dockerfile`: Caddy 2.11.9, pinned by tag and
  digest. The image holds only `*.html`, `css`, `img`, `js`, `vendor`; `.dockerignore` is an
  allow-list. A new top-level site folder must be added to both files.
- `js/config.js` is git-ignored and is not in the image. Caddy answers `/js/config.js` itself
  from the variables `API_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, read when Caddy
  starts, so a changed variable needs a redeploy. All three are public values. An unset one
  becomes an empty string and the health check still passes.
- `API_URL` is a reference to the same environment's backend domain; the two Supabase variables
  are references to the backend's public ones. The frontend never references the secret key or
  the OpenAI key.
- Headers on every response: `Content-Security-Policy: frame-ancestors 'none'`,
  `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`,
  `Strict-Transport-Security`, `Permissions-Policy`. Static files are sent with
  `Cache-Control: no-cache` (no build step, so file names carry no version) and are compressed.
  Dotfiles and anything outside the copied folders return 404.
- Health check: `GET /`, timeout 60 s.

### Settings live in Railway, not in the repository

Railway refused a config-as-code path for these services ("Config as Code is deprecated", it
points to `.railway/railway.ts`), so the start command, health checks, watch patterns, region and
restart policy are set on the service instances. `railway.json` files were written, found unread,
and removed (`c67280b`) — this project's own `backend/railway.json`/`frontend/railway.json`
(above) are unaffected; they belong to the other deployment.

### Rules

- Secrets are typed into the Railway dashboard by the owner. Claude does not read, list or print
  service variables (`railway variables`, `railway run` and `railway shell` are not used).
- Each environment has its own Supabase secret key and the OpenAI key is a dedicated one with a
  spend limit, so each can be revoked alone.
- Pull-request environments stay off: the repository is public and they would run a pull
  request's code with the service key.
- "Wait for CI" is off while the CI `backend` job is red ([open-items](open-items.md)).

### Roll back

In the Railway dashboard, open the service, pick the last good deployment and redeploy it; or
revert the commit on the branch and push.

## Open item: two parallel Railway deployments

`ATELIER` (this session, `eliafa92-blip`'s workspace) and `atelier` (another contributor's) both
claim to be *the* deployment of this app, built independently, in different regions, with
different frontend serving strategies (Node vs Caddy/Docker), and `atelier` also carries the
`OPENAI_API_KEY` the AI consultant feature uses. Neither was removed or changed to accommodate
the other. Which one is canonical — or whether both stay, serving different purposes — needs the
user's decision; see [open-items.md](open-items.md).

See [open-items.md](open-items.md) for what still needs doing before this is production-ready
beyond the deploy itself (rate limiting, email confirmation, etc.).
