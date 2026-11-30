# Architecture

Sources: `backend/app/`, `frontend/js/`, `supabase/migrations/`.

```
frontend/   static HTML + ES modules, no build step
backend/    FastAPI, Python 3.13, uv
supabase/   migrations and managed auth settings
```

Hosted on Railway as two services ([deployment.md](deployment.md)).

## Request path

1. The browser signs in with supabase-js (`frontend/js/api.js`). That is its only direct use of Supabase:
   sign-in, sign-up, and password recovery (`auth.html?mode=forgot` sends the reset email with
   `resetPasswordForEmail`; the link returns to `auth.html?mode=reset`, which must be in the auth redirect
   allowlist in `supabase/config.toml`, and sets the new password with `updateUser`). The forgot page shows
   the same message whether or not the address has an account.
2. Every data call goes to the backend at `/v1/...` with `Authorization: Bearer <JWT>`.
3. `backend/app/auth.py` verifies the token and builds a per-request Supabase client carrying it.
4. Responses use the envelope `{success, data, error}` (`backend/app/responses.py`).

## Access model

- **Reads** use the caller's JWT, so Postgres row-level security decides what is visible.
- **Writes** use the service key, after the payload is validated and an RLS-scoped read confirms access.
- Role `authenticated` has SELECT only. Role `anon` has nothing.
- A new table needs: RLS enabled, a SELECT policy, explicit grants, and an isolation test.

## Tables

`studios`, `studio_memberships` (owner or designer; one owned studio per user), `studio_invites`,
`projects`, `plan_versions` (insert only, unique `(project_id, version_no)`), `audit_events` (insert only).

`projects.studio_id` is nullable (migration `20261119143225`): a homeowner's project has no studio and is
visible only to its `client_user_id`. Quotas count per studio, and separately per user for studio-less
projects. The wizard attaches a remembered studio only when reached from a studio link
(`wizard.html?via=studio`), so an old link never silently shares a homeowner's project with that studio.

Phase 2 (`supabase/migrations/20261123*`): `project_briefs` (one JSON document per project),
`finish_selections` (unique per room and surface), `inspiration_assets`, `moodboard_items`,
`ai_conversations` (unique per project and user), `ai_messages`, `storage_deletions` (queue of files to remove).
Their SELECT policies go through `projects`, except conversations: only their own user reads them.

Budget (`supabase/migrations/20261127090000_estimates.sql`): `project_estimates` (currency) and
`estimate_items` (ordered lines); signed-in users read through project visibility only. The list is replaced
atomically by `replace_estimate` (advisory lock per project, service role only). API: `GET`/`PUT
/v1/projects/{id}/estimate` (amounts, totals and budget status computed on read, rounded half up per line) and
`GET /v1/estimate/sample` (`backend/app/data/sample_shopping_list.json`, synthetic). CSV import and export are
browser only (`frontend/js/budget-logic.js`); an import is saved through the same `PUT`.

Phase 2 writes work for projects without a studio; only a suspended studio blocks them.

Concurrent editing (`20261127100000_estimate_version_check.sql`): `PUT .../estimate` may send
`base_updated_at` (the `updated_at` it read, null for no list). The function refuses a stale base (`PT409`, HTTP
409) unless the stored list already equals the submitted one. Without the field the save is unconditional. The page
locks the list while saving, gives up after 30 s and offers export or reload on a conflict.

## Plan geometry

One JSON document per version, validated in `backend/app/schemas.py` and edited by pure functions in
`frontend/js/plan.js`.

```json
{ "schema": 1, "units": "cm", "rooms": [], "walls": [], "openings": [], "furniture": [] }
```

- An opening is positioned by `offset` along its wall, so it moves with the wall.
- Furniture `x`/`y` is the centre.
- A room may carry an `outline` (3–200 points, cm); its area and label then come from the outline, and it
  needs no walls.
- Limits: 100 rooms, 1000 of each other kind, coordinates within 100,000 cm, body under 2 MB.

## Editor

`frontend/js/editor/`: `main.js` (state, tools, keyboard, save), `render.js` (SVG), `pointer.js`
(drag, draw, pan, pinch, wheel), `panel.js` (inspector and versions). The whole canvas is redrawn on
each change; the plan object is never mutated.

## API

Studios, invites, studio activity (`GET /v1/studios/{id}/audit`, the latest 10 audit events, members
only): `backend/app/routes/studios.py`. Projects, versions: `backend/app/routes/projects.py`.
Quotas: 20 projects per client per studio, 500 versions per project.

## PDF import (browser only)

`import.html` reads a local PDF with vendored pdf.js (`frontend/js/import/pdf.js`), detects the scale and walls
(`walls.js`), and lets the user review on top of the drawing: switch walls off, pick a scale candidate, or
calibrate by clicking two points and typing the real length (detection re-runs at the new scale). It then
writes a normal draft (`plan.walls`) plus `underlay` placement in cm. The page image is kept in IndexedDB
(`underlay.js`, key `draft:<random>`, re-keyed to `project:<id>` on first save; placement in
`od.underlay.<projectId>`), and the editor draws it as an `<image>` above the grid. Nothing is uploaded: the
geometry sent to the server never contains the underlay. Guests can import. The user's real PDF is used only
locally for tuning and is never committed; tests generate synthetic PDFs with reportlab (dev dependency).

Design assistance (`backend/app/routes/design.py`, `consultant.py`, catalog in `backend/app/catalog.py`):
`GET /v1/catalog`; under `/v1/projects/{id}`: `brief`, `finishes`, `assets`, `moodboard`
(GET and PUT, assets POST and DELETE), `consultant/messages` (GET, POST). Every write goes through
`_writable_project`, which refuses a suspended studio.

- **Images:** private bucket `project-assets`, no storage policies. The backend checks the file's bytes
  (not the declared type), stores it under `<project_id>/<uuid>.<ext>` and returns signed URLs valid for
  10 minutes. Deleting an asset row, directly or by cascade, queues the file in `storage_deletions`;
  the backend removes queued files after an asset is deleted. The 30-image limit is enforced by a
  database trigger. The body cap is 6 MB for `POST .../assets` only, 2 MB elsewhere.
- **Consultant:** `reserve_ai_message` (database function) takes a per-user lock, counts the user's
  messages of the last 24 hours across all projects, and stores the user message before the paid call.
  The project context goes to OpenAI as a separate, escaped, untrusted input item, not in the
  system prompt. A failed call keeps its slot. The OpenAI client is a FastAPI dependency (`get_openai`)
  so tests replace it. `OPENAI_API_KEY` and `OPENAI_MODEL` are read from `backend/.env`; without a key
  the endpoint answers 503.
- **Frontend:** `design.html` (brief, materials, moodboard tabs), `consultant.html`; pure logic in
  `frontend/js/design-logic.js`.

## Browser-only features (2026-11-30)

- **Plan export** (`frontend/js/export/`): `drawing.js` turns a plan into shapes, labels and a page layout (pure),
  `dxf.js` writes DXF R12 with the y axis flipped (pure), `files.js` builds the SVG page, rasterises it to PNG,
  hands it to the print dialog for PDF, and downloads. Nothing is sent to the server.
- **Home page figure:** `frontend/js/marble-logic.js` (pure) and `frontend/js/pages/landing.js` (2D canvas).
