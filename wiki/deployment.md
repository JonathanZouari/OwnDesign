# Deployment

Sources: `backend/railway.json`, `frontend/railway.json`, `frontend/server.js`,
`frontend/.env.example`, `backend/.env.example`, `README.md`, the Railway project itself
(inspected and configured through the Railway MCP server and CLI).

## Services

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

## Project (created 2026-11-30)

One Railway project, **ATELIER**, in the `eliafa92-blip` personal workspace
(project id `9ddd9a73-cdc1-4ccb-a8e2-a6eed655f21e`), with two environments, each holding the two
services above:

| Environment | Branch | Backend domain | Frontend domain |
|---|---|---|---|
| `dev` | `dev` | `backend-dev-b3af8e5c.up.railway.app` | `frontend-dev-32121b20.up.railway.app` |
| `production` | `main` | `backend-production-e7caa867.up.railway.app` | `frontend-production-c0323285.up.railway.app` |

Both environments use the **same** Supabase project — the one already used for local/dev
testing — by the user's decision, to keep setup simple; `production` is not isolated from `dev`
at the database level. GitHub is connected to the `eliafa92-blip/OwnDesign` fork (`mine`), the
only repository Railway has access to under this account: `origin`
(github.com/JonathanZouari/OwnDesign, the team's repository) refused a push earlier in this
session (403, no write access), so that is not an option until the user has write access there.

**`production` tracks `main`, and `main` does not have this feature yet** (the product catalog,
Railway files and `server.js` only exist on `dev` so far; merging `dev` into `main` needs the
user to ask for it, per `CLAUDE.md`). Until then, `production`'s services build whatever is
actually on `main` — today, the pre-catalog app — not a broken deployment, just an older version.

## Manual setup steps — done vs. still open

Done: the project, both environments, both services in each, the GitHub connection, root
directories, start commands, health checks, and public domains.

Still open:

1. **Supabase environment variables are not set yet** (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SECRET_KEY` on each backend service; `API_URL`, `SUPABASE_URL`,
   `SUPABASE_PUBLISHABLE_KEY` on each frontend service, `API_URL` pointing at that environment's
   backend domain). Both backend deploys built successfully and then crashed on startup for
   exactly this reason (`backend/app/db.py`'s `Settings()` requires them).
2. Confirm auto-deploy on push (default on for a GitHub-connected service; not independently
   verified yet).
3. After variables are set, verify `GET <backend-url>/health` and that `<frontend-url>/` loads
   and can call that environment's backend (CORS via `ALLOWED_ORIGINS`, which also still needs
   setting on the backend to the matching frontend domain).

## Open items carried from before

- **Which GitHub remote**: resolved — `mine`, per above.
- **Which Supabase project per environment**: resolved — one shared dev project, per above.
- A second, isolated Supabase project for `production` is a possible later improvement, same as
  the existing CI-vs-local Supabase separation discussed in `wiki/open-items.md`.

See [open-items.md](open-items.md) for what still needs doing before this is production-ready
beyond the deploy itself (rate limiting, email confirmation, etc. — unrelated to Railway).
