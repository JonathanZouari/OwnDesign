# Decisions

Each line: the decision, who made it, why. Dates are in [log.md](log.md).

## By the user

- **Phase 1 first**, later phases afterwards.
- **AI through OpenAI API calls.** This overrides the PRD's "no paid API" constraint. The PRD text has not been updated.
- **English-only UI** (left to right).
- **Cloud Supabase**, in a new organisation created for this product.
- **UI follows the Stitch project** "AI Interior Design Platform" ([design.md](design.md)).
- **GitHub repository is public.** The user chose to publish with the existing commit author address.
- **Stitch screens for later phases stay as references** in `design/stitch/`; the two that match Phase 1 (client portal, studio dashboard) are built with real data only.
- **Working rules** in `CLAUDE.md`: plan first, Fable 5.2, three kinds of tests, security review at every stage, commit per finished piece of code, subagents for specialist work, memory in `wiki/`.
- **Product catalog and favorites task scope is exactly `../prd.md`** (outside this repository), not the other ideas in `../student-ideas.html`.
- **Product catalog and favorites UI is English, left to right**, like the rest of ATELIER. This overrides the Hebrew/RTL line in that PRD's UX section; every other UX requirement there still applies.
- **Stitch MCP step skipped for the product catalog and favorites screens.** This session's Stitch connector cannot see the "AI Interior Design Platform" project (not in its owned or shared project list, and direct access by id was refused), so the two new screens were built directly against the existing CSS design system instead of through a pulled Stitch mockup. The user chose this over creating a disconnected new Stitch project or sharing project access.
- **Tests run in GitHub Actions**, the Supabase-backed ones included. The three Supabase values are kept as secrets of the GitHub environment `ci`; this was the first approved exception to "secrets only in git-ignored files".
- **Hosting on Railway, two separate deployments exist** ([deployment](deployment.md)): this session built project `ATELIER` (environments `dev`/branch `dev` and `production`/branch `main`, each with a `backend`+`frontend` service, Node-served frontend); another contributor independently built project `atelier` with the same layout but a Caddy/Dockerfile frontend. Railway service variables are the second approved place for secrets (after the CI environment above); the user types them into the dashboard, never Claude.
- **`ATELIER`'s two environments each get their own Supabase project** (2026-11-30, the user, reversing an earlier "share one project" choice): `ATELIER-dev` and `ATELIER-main`. The separate `atelier` deployment still shares one Supabase project between its `dev` and `production` ([open-items](open-items.md)).
- **The other deployment's frontend is served by Caddy from a Dockerfile**: the site has no build step and its `npm start` calls Python, so auto-detection picks the wrong runtime; Caddy also produces `js/config.js` from variables and sends the security headers a meta tag cannot. This session's `ATELIER` deployment solves the same problem with a small Node `server.js` instead.
- **A separate Supabase secret key for CI**, created and entered by the user, so it can be revoked without breaking local work.
- **The CI check reports only.** No branch protection for now.

## By Claude (open to change)

- **FastAPI**, managed with `uv`; **no-build frontend** with plain ES modules. Smallest stack that meets the PRD's "Python backend, HTML/CSS frontend".
- **All writes go through the backend with the service key; users have SELECT only.** The approved plan limited the service key to three operations. Widened so geometry validation and the audit trail cannot be bypassed through the Supabase Data API ([architecture.md](architecture.md)).
- **One JSON document per plan version**, in centimetres. The current plan is the latest version; no separate floor-plan table.
- **supabase-js is vendored**, not loaded from a CDN, with a `script-src 'self'` policy. Came out of the security review.
- **Product name "ATELIER"** in the UI, taken from Stitch. The PRD leaves the name undecided.
- **Phase 2 data model:** the brief is one JSON document per project; finishes and the moodboard are saved as a whole set (delete then insert, not atomic, saving again recovers).
- **Consultant memory policy** (PRD 5.4 leaves it open): messages are stored per project and user, private to that user, capped at 30 a day per user. A failed OpenAI call still uses a slot because it may have been billed.
- **Images go through the backend**, not directly to storage, so type, size, count and access are checked in one place.
- **Later-phase widgets shown in Stitch are left out** (AI advisor, credits, budget, compliance badges) so the UI shows no fake data.
- **Product catalog names avoid the existing "catalog" naming** (`/v1/catalog`, `backend/app/catalog.py`, `frontend/js/catalog.js` already mean design styles/materials and editor furniture): the new feature is `products`/`favorites` throughout, API, files and tables.
- **The ~85 products live in the database, seeded by migration**, not as a static Python list: `project_favorites` references a product by foreign key, and the PRD's own proposal already treats them as persisted data.
- **No server-side search, filtering or pagination for `GET /v1/products`.** At today's size (under 100 rows) it is one small payload fetched once; search, the category/type/price filters and same-type comparison are pure client-side operations over it, the same way the editor's furniture catalog and the design brief's styles/materials already work. Revisit if the catalog grows far past a few hundred rows.
- **Favorite cost and totals are computed in Python with `Decimal`, not in SQL**, on the read path only (no write needs to be atomic with it): one place owns the one rounding rule, easy to unit-test (`backend/tests/test_favorites_math.py`) independently of a live database.
- **Approval is optimistic on quantity**, not a new version column: the client sends the quantity it currently sees, and the service-role update additionally filters on that quantity; zero rows affected means it changed underneath the approval attempt (PRD requirement that approval applies to the quantity shown at approval time).
- **The database trigger enforces quantity shape and the approval-reset rule as defense-in-depth**, even though the backend route already validates and resets both, so a write that reaches the table by any means still can't leave an approved favorite with an invalid or changed-but-still-approved quantity.
- **Subagent and model substitutions for this task:** `CLAUDE.md` names `everything-claude-code:database-reviewer`/`security-reviewer`/`code-reviewer`/`python-reviewer`/`e2e-runner`, `ux-ui-designer` and pins every subagent to Fable 5.2; none of the `everything-claude-code` plugin agents were available in this session, and Fable 5.2 returned a usage-credits error. `general-purpose` agents on the default model did the specialist work instead (schema/seed drafting, security review, UI/UX); the `security-review` and `code-review` skills (available in this session) covered the review steps. Flagged here rather than silently resolved.
- **Pull requests never get secrets**; the full suite runs on push to `dev`/`main` only ([testing.md](testing.md)). Came out of the security review of the CI plan.

## From merged pull requests

Made by outside contributors in their own forks and accepted when the owner had the pull request merged.
A pull request's wiki text may say "the user": that is the contributor's own user, never this project's owner.
Such lines are moved here and reworded when the pull request is merged.

- **A 3D walkthrough in the plan editor** (pull request #14), first person rather than a rotating or isometric
  view. It goes against PRD 3.3, which excluded interactive 3D navigation; the PRD text has not been updated.
- **three.js, vendored**, for the walkthrough, with controls written here (pull request #14). Its ready-made
  controls need an import map, which the `script-src 'self'` policy would block as an inline script.
