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

**`production` tracks `main`, and `main` does not have this feature yet** (the product catalog,
Railway files and `server.js` only exist on `dev` so far; merging `dev` into `main` needs the
user to ask for it, per `CLAUDE.md`). Until then, `production`'s services build whatever is
actually on `main` — today, the pre-catalog app — not a broken deployment, just an older version.

## Manual setup steps — done vs. still open

Done: the project, both environments, both services in each, the GitHub connection, root
directories, start commands, health checks, public domains, and the two Supabase projects
(migrated and configured).

All four services now have their environment variables **set**, by request, with placeholders
standing in for the two values the user adds by hand (per the "do not handle secrets" rule
above): `SUPABASE_PUBLISHABLE_KEY` and, on the backends only, `SUPABASE_SECRET_KEY`. Everything
else was set to its real value, since none of it is secret: `SUPABASE_URL` (the project's public
API host), `API_URL` and `ALLOWED_ORIGINS` (the services' own Railway domains, already public).

Still open:

1. ~~The user replaces the placeholder `SUPABASE_PUBLISHABLE_KEY`/`SUPABASE_SECRET_KEY` values~~
   — **done for both environments as of 2026-11-30.** Took several rounds: the user repeatedly
   copied `ATELIER-main`'s keys into `dev` (same dashboard tab left open from `production`'s
   setup), which also dragged `SUPABASE_URL` along with it each time. Fixed by comparing both
   environments' `frontend` `js/config.js` (publicly served, not secret) until they showed two
   distinct Supabase projects, re-set `SUPABASE_URL` directly (not secret, known value) when it
   drifted, and had the user paste the publishable key into chat for a side-by-side check before
   saving — never the secret key, which stayed between the user and the Supabase/Railway
   dashboards throughout.
2. Confirm auto-deploy on push (default on for a GitHub-connected service; not independently
   verified yet).
3. ~~After the real keys are in, verify `GET <backend-url>/health` and that `<frontend-url>/`
   loads and can call that environment's backend.~~ — **done for both.** `dev`: `/health` → 200,
   `/v1/products` → 401 (correctly requires a session). `production`: `/health` → 200,
   `/v1/products` → 404 (correct: `main` doesn't have this feature yet, see below).
4. `auth.site_url`/`additional_redirect_urls` on both Supabase projects are still the local-dev
   values from `supabase/config.toml` (`http://localhost:5500`), not the real Railway frontend
   domains — update via `supabase config push` once the user wants that tightened.

**Found and fixed 2026-11-30: all four services were connected to `main`, not split by
environment.** When GitHub was connected, every service in both `dev` and `production` ended up
tracking branch `main` at the old pre-catalog commit — `dev`'s own services were silently serving
`main`'s code, which is why `/v1/products` 404'd even with the real keys in. Fixed for `dev`
only (`connect-service-source` with `branch: "dev"`, staged to the `dev` environment, then
`accept-deploy`) — confirmed by a fresh deploy from the `dev` branch and `/v1/products` returning
401 (route exists, needs auth) instead of 404. **`production` was left on `main` deliberately**
(that is the correct, intended source for it) but was never actually verified against `dev`'s
mistake until this check — worth re-confirming before relying on it.

## Open items carried from before

- **Which GitHub remote**: resolved — `mine`, per above.
- **Which Supabase project per environment**: resolved — two separate projects, one per
  environment, per above (reversing the earlier "one shared project" decision).

See [open-items.md](open-items.md) for what still needs doing before this is production-ready
beyond the deploy itself (rate limiting, email confirmation, etc. — unrelated to Railway).
