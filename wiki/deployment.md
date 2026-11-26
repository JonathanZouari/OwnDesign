# Deployment

Sources: `backend/railway.json`, `frontend/railway.json`, `frontend/scripts/write-config.sh`,
`frontend/.env.example`, `backend/.env.example`, `README.md`.

## Services

Each of `backend/` and `frontend/` is deployed as its own Railway service, each with its root
directory set to that folder.

| Service | Start command | Health check |
|---|---|---|
| backend | `uv run uvicorn app.main:app --host 0.0.0.0 --port $PORT` | `GET /health` |
| frontend | `sh scripts/write-config.sh && python3 -m http.server $PORT` | `GET /index.html` |

The frontend has no server-side logic; `write-config.sh` only generates the git-ignored
`js/config.js` (from `API_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`) before the static
file server starts, so the same static files serve a different backend and, if needed, a
different Supabase project per environment.

## Planned environment layout

One Railway project, two environments, each with the two services above:

| Environment | Branch | Backend env vars | Frontend env vars |
|---|---|---|---|
| `dev` | `dev` | `backend/.env.example` vars; `ALLOWED_ORIGINS` = the `dev` frontend's URL | `API_URL` = the `dev` backend's URL; `SUPABASE_URL`/`SUPABASE_PUBLISHABLE_KEY` |
| `production` | `main` | same vars; `ALLOWED_ORIGINS` = the `production` frontend's URL | `API_URL` = the `production` backend's URL; `SUPABASE_URL`/`SUPABASE_PUBLISHABLE_KEY` |

## Manual setup steps (not automated; need the user's go-ahead each time)

1. Create one Railway project.
2. Add environments `dev` and `production`.
3. In `dev`, add a `backend` service (root `backend/`) and a `frontend` service (root
   `frontend/`), both tracking the `dev` branch of the GitHub repository.
4. In `production`, add the same two services, tracking `main`.
5. Set each service's environment variables per the table above.
6. Confirm auto-deploy on push is on for each service/branch pairing.
7. After the first deploy, check `GET <backend-url>/health` and that `<frontend-url>/index.html`
   loads and can call that environment's backend (CORS via `ALLOWED_ORIGINS`).

## Open before this can be done

- **Which Supabase project per environment.** One project shared by `dev` and `production`, or a
  separate project per environment for real isolation — not decided yet.
- **Which GitHub remote.** The repository has two remotes, `origin`
  (github.com/JonathanZouari/OwnDesign) and `mine` (github.com/eliafa92-blip/OwnDesign), currently
  at the same commit. Railway's GitHub connection watches one specific remote/repository; which
  one has not been decided.

Nothing above has been created yet. See [open-items.md](open-items.md).
