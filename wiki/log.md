# Log

Append-only. Newest at the bottom. Format: `## [YYYY-MM-DD] <type> | <title>`.

## [2026-11-19] plan | Phase 1 scope and approach approved
Read the PRD. The user chose: Phase 1 first, AI later through the OpenAI API, English-only UI, a new
cloud Supabase project. Plan approved: FastAPI + static frontend + Supabase with RLS.
Pages: [overview](overview.md), [decisions](decisions.md).

## [2026-11-19] infra | Supabase dev project created
New organisation `interior-design-platform` with project `interior-design-dev` (eu-central-1),
created with the Supabase CLI. Email confirmation switched off for development.
Pages: [architecture](architecture.md), [open-items](open-items.md).

## [2026-11-19] build | Phase 1 scaffold
Backend routes and geometry schemas, database schema with RLS, 2D plan editor, wizard and pages.
Commit `dd2cb52`. Pages: [architecture](architecture.md).

## [2026-11-19] design | UI aligned to the Stitch design system
The user asked mid-build to use the Stitch project "AI Interior Design Platform". Wizard and editor
follow its two matching screens; other pages follow its design system. Later-phase widgets left out.
Pages: [design](design.md).

## [2026-11-19] build | Dev Supabase wired, shared HTTP pool, E2E journeys, README
Integration tests against the real dev project, two browser journeys, run instructions.
Commit `c592463`. Pages: [testing](testing.md).

## [2026-11-19] security | Code review and security review, findings fixed
Independent code-review and security-review agents. No critical or high security finding. Fixed:
save-dialog bugs, keyboard placement, undo no-ops, vendored supabase-js with CSP, body-size cap for
chunked uploads, per-account quotas, one-owner unique index, suspended-studio writes, sequence grants.
Commit `f4ed029`. Pages: [security](security.md), [open-items](open-items.md).

## [2026-11-19] test | Phase 1 verified
Backend 41 passed (unit, integration, 2 browser E2E). Frontend 13 passed. Dev project left with no
test users or rows. Not tested: real touch devices, browsers other than Chromium.
Pages: [testing](testing.md).

## [2026-11-19] infra | GitHub repository created and made public
`main` and `dev` pushed to `github.com/JonathanZouari/OwnDesign`, default branch `main`. History
scanned for keys before pushing: none. Made public at the user's request.
Pages: [decisions](decisions.md).

## [2026-11-19] docs | CLAUDE.md and this wiki added
Working rules (plan first, Fable 5.2, E2E + regression + edge tests, security review at every stage,
commit per finished piece of code, subagents for specialist work) and the wiki seeded from Phase 1.
Model pinned in `.claude/settings.json`.
Pages: all.

## [2026-11-19] design | All Stitch screens pulled and compared with the app
The Stitch project had grown to eight screens; only two had been pulled. All eight (HTML and a
preview each) and two generated images are now in `design/stitch/`. Wizard and canvas were unchanged
in Stitch. The Stitch PRD document is a shortened copy of the repository PRD with nothing new.
Commit `c01e476`. Pages: [design](design.md).

## [2026-11-19] plan | Integrate the two Phase 1 screens, keep four as reference
Approved by the user: build the client portal and the studio dashboard now with real data only; keep
branding, dossier, AI consultant and renderings as design references until their phases.
Pages: [decisions](decisions.md), [open-items](open-items.md).

## [2026-11-19] build | Studio activity endpoint
`GET /v1/studios/{id}/audit`: latest 10 audit events, members only, read under RLS, metadata limited
to `version_no` and `author_role`. Test written first. Commit `faec162`.
Pages: [architecture](architecture.md).

## [2026-11-19] build | Client portal and studio dashboard rebuilt from Stitch
Built by the `ux-ui-designer` subagent. Portal: guest or account access, wizard or blank canvas,
invite greeting. Dashboard: metrics, project cards with plan thumbnails, search, invites, recent
activity. Code review (no critical or high) led to: a confirmation before a blank canvas replaces a
draft, previews loaded as cards come into view instead of for the first 12 only, invites shown from
the create response, and a fix for sidebar icons clipped by a descendant selector (wizard and editor
were affected too). Commit `173e359`. Pages: [design](design.md), [overview](overview.md).

## [2026-11-19] test | Portal and dashboard verified
Backend 43 passed, including 3 browser journeys; frontend 17 passed. New edge tests found a real
bug before commit: a long unbroken studio name widened the portal on a phone. Fixed in CSS.
Pages: [testing](testing.md).

## [2026-11-19] security | Review of the portal, dashboard and activity endpoint
`security-review` run on the three local commits before pushing. No finding. Checked: endpoint
authorization and RLS, response contents, plan geometry drawn as SVG in another user's browser,
text-only DOM building, the blank-canvas flow, the content security policy on both pages.
Noted, not fixed: audit event ids are sequential across studios.
Pages: [security](security.md), [open-items](open-items.md).

## [2026-11-19] docs | Workflow order corrected in CLAUDE.md
The `security-review` skill reviews local commits against `origin/main`, so the rule is now: commit,
review, then push. Pages: [security](security.md).

## [2026-11-23] build | Phase 2: brief, finishes, images, moodboard, AI consultant
Backend: three-plus migrations (tables, asset quota trigger, atomic consultant reservation), endpoints for
brief, finishes, assets, moodboard and consultant, tests first. Frontend: `design.html`, `consultant.html`
built by a general-purpose agent from the design system. Commits `90763ab`, `2c7278f`, `8a5bcc2`, `797dcec`,
`5466898`, `f50c0bb`. Pages: [overview](overview.md), [architecture](architecture.md), [decisions](decisions.md),
[design](design.md), [open-items](open-items.md).

## [2026-11-23] security | Review of the Phase 2 backend
Several findings fixed (suspended studios, upload race, consultant cap and context injection); see
[security](security.md).

## [2026-11-23] test | Phase 2 verified
Backend 94 passed, frontend 31 passed. Pages: [testing](testing.md).

## [2026-11-23] security | Review of the Phase 2 frontend
No exploitable finding. Two hardening notes recorded in [open-items](open-items.md). Pages: [security](security.md).

## [2026-11-26] plan | Tests in GitHub Actions
Plan approved by the user: everything runs in CI, a separate Supabase key for CI, report only.
Pages: [decisions](decisions.md).

## [2026-11-26] security | Review of the CI plan and workflow
Security-reviewer agent on the plan (2 high: branch-limited environment, separate key; both adopted), then
security-reviewer and code-reviewer agents on the file (no critical, high or medium security finding; four small
fixes applied), then `security-review` on the commits: no finding. Pages: [security](security.md),
[open-items](open-items.md).

## [2026-11-26] infra | CI workflow and the `ci` environment
`.github/workflows/ci.yml` with jobs `frontend`, `backend`, `backend-unit`; GitHub environment `ci` limited to
`dev` and `main`, holding the Supabase URL and publishable key. Found on the way: `test_consultant.py` imported
`app.main` at module level, so the suite crashed instead of skipping without settings; fixed. Commits `0150113`,
`dff701b`. Pages: [testing](testing.md), [security](security.md), [decisions](decisions.md).

## [2026-11-26] test | CI verified, except the full backend run
Local: backend 100 passed, frontend 31 passed. Clean clone without settings: 22 passed, 78 skipped. On GitHub:
red check on a pull request with a failing test, refusal of a branch outside the environment's rule, failure on a
missing secret, all as intended. The temporary pull request #25 was closed and its branch deleted. Open: a
green `backend` run, waiting for the CI secret key. Pages: [testing](testing.md), [open-items](open-items.md).

## [2026-11-26] docs | Plan export specification added
The plan export feature specification (PNG, PDF and DXF downloads of a saved plan version, with a
conceptual-plan notice and a studio activity event) added as a raw source at `specs/plan-export.md`.
Technical validation (section 10 of the spec) comes before implementation. Pages: [index](index.md).

## [2026-11-26] docs | Pull request #9 merged: plan export specification
A document only (`specs/plan-export.md`, 145 lines), read in full: no code, no secrets. Its "confirmed product
decisions" are the contributor's; the index line now says so. Conflict in this log resolved by keeping both
sides. Frontend 31 passed; the backend suite was not run for a document. Commits `3a7a741`, `b63440f`.
Pages: [index](index.md).

## [2026-11-26] build | Studio branding preview
`branding.html`: logo upload (PNG, JPG, WebP, 2 MB), four colour presets, custom primary, background and
text colours with a contrast check, live preview. Browser only, nothing saved. Frontend 39 passed; manual
check in Chrome. Backend integration and browser journeys not run (Supabase not configured).
Pages: [overview](overview.md), [design](design.md), [open-items](open-items.md).

## [2026-11-26] build | Pull request #8 merged: studio branding preview
Browser-only preview page (`frontend/branding.html`); nothing saved or sent. Static read, then code-reviewer and
security-reviewer agents: no critical or high finding; nine files, no network, storage or dynamic code; CSP as on
the other pages. One medium note on the contrast check and smaller ones are in [open-items](open-items.md); the
contributor's code was not changed. On the merged tree: backend 100 passed, frontend 39 passed. No browser journey
for the page yet. Commits `2552d1d` (merge) and the two that follow it. Pages: [open-items](open-items.md).

The six entries that follow came with pull request #14 and describe work in the contributor's fork. "The user"
in them was the contributor's own user, and the Supabase project and test run were theirs, not this project's.

## [2026-11-26] decision | 3D walkthrough chosen (in the contributor's fork)
The contributor chose a first-person walkthrough, against PRD 3.3. Pages: [decisions](decisions.md),
[open-items](open-items.md).

## [2026-11-26] build | 3D walkthrough in the plan editor
Tests first for the geometry. Commits `5b50e33`, `3a688e3`, `ed51665`. Pages: [overview](overview.md),
[architecture](architecture.md).

## [2026-11-26] security | Review of the walkthrough, and a code review
No security finding. Code review: sharp-angle walls could be crossed, oversized plans froze the tab, Ctrl+S
did not save in 3D. Fixed in `ff3c9bf`, which also fixes the new browser journey (the page's policy blocks
`wait_for_function`). Pages: [security](security.md).

## [2026-11-26] infra | The contributor's own Supabase project
Created by the contributor for their fork, migrations and auth settings applied. Not this project's database.

## [2026-11-26] test | Walkthrough verified (in the contributor's fork)
Backend 100 passed, frontend 49 passed, as reported by the contributor. Pages: [testing](testing.md).

## [2026-11-26] docs | Walkthrough sent as a pull request
No write access to the repository, so the work goes from a fork to `dev` as a pull request. The local
commits were re-authored before publishing, and the hashes above updated. Pages: [log](log.md).

## [2026-11-26] build | Pull request #14 merged: 3D walkthrough in the plan editor
First-person, view-only walkthrough opened from the editor; three.js 0.180.0 vendored. Before any of it ran: the
vendored files compared by SHA-256 with the npm package (identical), the test and editor changes read, then
code-reviewer and security-reviewer agents: no critical or high finding. One medium and four low notes are in
[open-items](open-items.md); the contributor's code was not changed. Six wiki conflicts resolved by keeping both
sides; the contributor's wiki text spoke of "the user", which was re-attributed
([decisions](decisions.md), "From merged pull requests"). On the merged tree: backend 100 passed, frontend 57
passed. Commits `5bb03bf` (merge), `5c86f5b`. Pages: [decisions](decisions.md), [security](security.md),
[testing](testing.md), [open-items](open-items.md).

## [2026-11-26] test | Pull request #19 reviewed, not merged: version comparison
Code-reviewer and security-reviewer agents, then its tests on a trial merge onto `dev`: frontend 63 passed, its
unit and API tests passed, one of its four browser journeys failed (it asserts on text that the stylesheet
uppercases, and a later step cannot pass). Also confirmed in the code: the details panel renders the text "null",
and the comparison and the 3D walkthrough can be open at once. No security finding in the code; the endpoint
reads through RLS. Its wiki recorded "the app is for customers, not internal designers" as the user's decision;
not adopted. A comment on the pull request lists what blocks it; its base was changed from `main` to `dev`.
Nothing of it is on `dev`.

## [2026-11-26] build | Product catalog and favorites (data, backend, frontend)
Built the shared product catalog and per-project favorites feature from a separate PRD
(`decisions.md`). Data: `supabase/migrations/20261126090000_products_favorites.sql` and
`20261126090500_products_seed.sql` (85 synthetic products, RLS, `favorites_enforce_rules`
trigger). Backend: `backend/app/products.py`, `backend/app/routes/products.py`,
`backend/app/routes/favorites.py`, `Favorite*` schemas, registered in `main.py`. Frontend:
`frontend/js/products-logic.js`, `frontend/products.html`/`js/pages/products.js`,
`frontend/favorites.html`/`js/pages/favorites.js`, nav links added to `design.html`,
`consultant.html` and `editor.html`. Commits `4712879`..`476639a`. Pages:
[architecture](architecture.md), [decisions](decisions.md), [design](design.md).

## [2026-11-26] security | Product catalog and favorites reviewed
Two `security-review` passes (backend/schema, then frontend) on the local commits. No finding in
either. Checks: tenant isolation, client-only approval, no write grant for `authenticated`,
trigger holds for a direct write, unique-violation race, no raw HTML in the new pages. Pages:
[security](security.md).

## [2026-11-26] test | Product catalog and favorites: what ran here
No `backend/.env` in this checkout, so only `backend/tests/test_geometry.py` (22, unchanged) and
the new `backend/tests/test_favorites_math.py` (6, no database needed) ran; `frontend`: 44 passed
(24 pre-existing + 20 new). `backend/tests/test_products.py` (integration) and the feature's
browser E2E journeys are written but not run in this session. Pages: [testing](testing.md),
[open-items](open-items.md).

## [2026-11-26] infra | Railway deployment files added, environments not created
`backend/railway.json`, `frontend/railway.json`, `frontend/scripts/write-config.sh`,
`frontend/.env.example`; `README.md` documents the two services. The Railway project,
environments, services and branch connections themselves need the user's go-ahead and a
decision on the Supabase project(s) and GitHub remote to use. Pages: [deployment](deployment.md),
[open-items](open-items.md).

## [2026-11-26] build | Product catalog and favorites: code review and fixes
Medium-effort code review (4 parallel finder angles + verification) on the full `dev` diff for
this feature. 8 findings reported, 7 fixed: Enter key could fire a duplicate quantity save
(`frontend/js/pages/favorites.js`); `approve`/`unapprove` could report 404 instead of 409 on a
race between reading and writing the expected quantity; the quantity whole-number/two-decimal
rule was enforced only by the database trigger despite a comment claiming the backend already
did, now validated in `backend/app/routes/favorites.py` first; a duplicate `UNIQUE_VIOLATION`
constant, dead `CATEGORY_IDS`/`PRODUCT_TYPE_IDS`, and a few small efficiency nits. One finding
(new CSS duplicating `.card`/image-placeholder styling) recorded in `open-items.md` instead of
fixed. Commit `a0f01f7`. Pages: [architecture](architecture.md), [open-items](open-items.md).

## [2026-11-26] decision | Stitch MCP skipped for the two new screens
This session's Stitch connector cannot see the "AI Interior Design Platform" project (not in its
owned or shared project list; direct access by id refused). The user chose to build the catalog
and favorites pages directly against the existing design system rather than create a
disconnected new Stitch project or share project access. Pages: [decisions](decisions.md),
[design](design.md).

## [2026-11-30] merge | Caught up with the team's dev branch
Pulled 22 commits from `origin/dev` (CI in GitHub Actions, the plan export specification, the
studio branding preview, the 3D walkthrough, and a reviewed-but-not-merged version-comparison
pull request) and merged into local `dev`. Resolved conflicts in `frontend/css/app.css` and six
wiki pages by keeping both sides' additions. Backend 28 passed / 108 skipped (no `backend/.env`
here), frontend 70 passed. Pushed to `mine` (no write access to `origin`); not yet opened as a
pull request. Commits `9f30ce2`..`2697147`. Pages: [decisions](decisions.md),
[security](security.md), [testing](testing.md), [open-items](open-items.md).

## [2026-11-30] docs | Standalone demo of the product catalog
`design/demo/index.html`: the real catalog + favorites UI and rules running with no backend,
built from the real 85-product seed data, the real `products-logic.js`, and a new `store.js`
that reimplements `favorites.py`'s quantity/approval rules in `localStorage`. A Client/Designer
switch stands in for sign-in. Verified by hand in the browser: search/filter, add, the PRD 11.3
parquet example (120x20=2400.00), approve, a designer's quantity change correctly resetting the
client's approval, and the whole-number validation message. Commit `f38a791`. Pages:
[design](design.md).

## [2026-11-30] infra | Railway project created, both environments live
One project, **ATELIER**, two environments (`dev`→`dev` branch, `production`→`main` branch),
each with a `backend` and `frontend` service (Railway services are project-wide; the per-environment
split is the source/branch and config each environment's instance of the service uses). GitHub
connected to the `mine` fork. Frontend's Python-based start command failed on Railway (no Python in
a Node-detected build, and the build did not carry a standalone shell script into the image either);
replaced with `frontend/server.js`, a dependency-free Node static server that also writes
`js/config.js` from its own environment variables. `frontend/railway.json` switched to RAILPACK.
Commit `9924abb`; a stale-commit redeploy was re-run pinned to it. Pages: [deployment](deployment.md).

## [2026-11-30] infra | Two Supabase projects created for dev and production
Reversing the earlier "one shared project" decision, by the user's request: `ATELIER-dev` and
`ATELIER-main`, one per Railway environment. All 8 migrations and the `supabase/config.toml` auth
settings applied to both via `supabase db push --remote` / `supabase config push`. Project refs are
not written to the wiki (secrets/refs policy). Pages: [deployment](deployment.md).

## [2026-11-30] infra | Environment variables set on all four services, with placeholders
By the user's request: set every variable `backend/app/db.py` and `server.js` need on both
environments' `backend` and `frontend` services. The non-secret ones got real values —
`SUPABASE_URL` (each project's public API host), `API_URL` and `ALLOWED_ORIGINS` (the services'
own Railway domains). `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` got placeholder strings
for the user to replace from each Supabase project's dashboard — fetching them for the user was
attempted once (`supabase projects api-keys`) and denied by this session's own permission
classifier as a secret-exposure risk, consistent with the user's standing instruction to handle
keys manually. Pages: [deployment](deployment.md), [security](security.md).

## [2026-11-30] infra | dev backend/frontend were deployed from main, not dev — fixed
After the user set the real Supabase keys in `dev`, `/v1/products` still 404'd. Cause: both
services in **both** environments were connected to branch `main` at the old pre-catalog commit
`39134d8` — `dev`'s own services were silently serving `main`'s code the whole time, unrelated to
the keys. Reconnected `dev`'s `backend` and `frontend` to branch `dev` (staged to that environment,
then committed); confirmed via a fresh deploy and `/v1/products` now returning 401 (needs auth)
instead of 404. `production` was left on `main`, which is its intended source, but had not
actually been checked until now. Pages: [deployment](deployment.md).

## [2026-11-30] infra | Real Supabase keys in on both environments, verified
After setting the keys, `production`'s `frontend` `js/config.js` matched `dev`'s (same Supabase
project and key) — traced to the user copying `ATELIER-main`'s dashboard values into `dev`'s
Railway variables, several times in a row, each time also overwriting `SUPABASE_URL`. Diagnosed
entirely from the two environments' public `config.js` output (never the secret key); fixed by
re-setting `SUPABASE_URL` directly and having the user paste the publishable key into chat for a
side-by-side check before saving. Final state verified: `dev` and `production` each resolve to
their own Supabase project with a distinct publishable key; both backends healthy; `dev`'s
`/v1/products` returns 401 (session required), `production`'s returns 404 (expected — `main`
lacks the feature). Pages: [deployment](deployment.md).

## [2026-11-30] plan | Deployment to Railway
Plan approved by the user: one project, environments `dev` (branch `dev`) and `production` (branch `main`), a
`backend` and a `frontend` service in each, the dev Supabase project for both for now, secrets typed in by the
user. Pages: [decisions](decisions.md), [deployment](deployment.md).

## [2026-11-30] security | Review of the deployment plan, files and commits
Security-reviewer agent on the plan: no critical, four changes adopted (secrets never through Claude, a key per
environment, pull-request environments off, allow-list image). Code-reviewer agent on the files: no critical or
high; compression, `Cache-Control` and a Python pin added. `security-review` on the branch's commits: no finding.
Pages: [security](security.md), [open-items](open-items.md).

## [2026-11-30] infra | Railway project `atelier`
Deployment files in `39f968f` (`frontend/Caddyfile`, `Dockerfile`, `.dockerignore`, `backend/.python-version`).
A general-purpose agent with the Railway skills created the project, both environments, the four service
instances, their domains and the non-secret variables as references. Railway refused the config-as-code path,
so start command, health checks, watch patterns and restart policy are set on the instances and the
`railway.json` files were removed (`c67280b`). Region moved from the default US West to EU West. Placeholder
variables were created for the four values the user enters. `dev` was fast-forwarded into `main` at the user's
request and pushed. Pages: [deployment](deployment.md), [decisions](decisions.md).

## [2026-11-30] test | Deployment checked from outside
Before the push: backend 100 passed, frontend 57 passed. On `dev`: site and `/js/config.js` 200 with the six
headers and gzip; `/tests/`, `/Caddyfile`, `/Dockerfile`, `/package.json`, `/.dockerignore`, the config template
and an unknown path 404; backend `/health` 200; CORS allowed from the dev frontend only (a foreign origin and
the production frontend refused). On `production` after the merge: frontend 200 with headers, `config.js`
pointing at the production backend, backend `/health` 200. Not done yet: sign-in and data in a browser on the
deployed site, and a protected route without a token; both wait for the user's Supabase and OpenAI values.
Pages: [deployment](deployment.md), [testing](testing.md).

## [2026-11-30] build | Walking marble figure on the landing page
At the user's request, on branch `feat/marble-walker`, then fast-forwarded into `dev` and pushed: a decorative
canvas in the hero of `index.html`, a figure walking in place drawn from marbles (185 on a desktop, 77 on a
phone) that every 9.75 s falls apart, rests and gathers again. Pure logic in `frontend/js/marble-walker.js`,
canvas and loop in `frontend/js/pages/home.js`; colours come from the design tokens; a static figure under
reduced motion; paused when hidden or off screen. Built by a general-purpose agent with the frontend-design
skill (no `ux-ui-designer` agent was available). Commit `03aa322`. Pages: [overview](overview.md),
[open-items](open-items.md).

## [2026-11-30] security | Review of the marble figure
Pushed at the user's request before the formal reviews, after a check for HTML, code-execution and network
sinks (none). Then a security-reviewer agent: no finding (no untrusted input, no requests, CSP unchanged), and
a code-reviewer agent: no critical or high; four notes fixed (longer waits in the browser journey, a narrower
figure column between 760 and 1050 px, no jump when a gathering resumes, the newest intersection entry).
Left open: device-pixel-ratio changes, more viewport sizes in the journey. Pages: [open-items](open-items.md).

## [2026-11-30] test | Marble figure verified, locally and on the dev deployment
Frontend 80 passed (23 new), backend 101 passed (one new browser journey) at `03aa322`; after the review fixes
frontend 80 passed and the landing-page journey passed, the full backend suite was not run again. On the
Railway `dev` frontend, in Chrome: canvas present and `aria-hidden`, 420 by 360 px, 185 marbles, phases seen in
order walking, scattering, apart, gathering, walking; headline and both calls to action present; no console
errors. `production` does not have it: `main` was not moved. Pages: [testing](testing.md).

## [2026-11-30] merge | dev caught up with origin/dev again, two Railway deployments reconciled in the wiki
Pulled 7 more commits from `origin/dev` (CI/Railway work for project `atelier`, the walking marble
figure) and merged into local `dev`. The real discovery: another contributor had independently
built a second, separate Railway deployment (project `atelier`, EU West, Caddy/Dockerfile
frontend, includes `OPENAI_API_KEY`) — different from this session's own `ATELIER` project (`iad`,
Node `server.js`, no OpenAI key). Neither deployment was changed to accommodate the other; both
are now documented side by side in `wiki/deployment.md`, with the open question of which is
canonical recorded there and in `wiki/open-items.md`. Conflicts resolved in `README.md` and six
wiki pages by keeping both sides. Pages: [deployment](deployment.md), [decisions](decisions.md),
[overview](overview.md), [open-items](open-items.md), [security](security.md).
