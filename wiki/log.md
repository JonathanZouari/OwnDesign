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

## [2026-11-19] docs | Model split: Opus 5.5 plans, Sonnet 5.5 executes
Replaced Fable 5.2 with `opusplan` in `.claude/settings.json`; CLAUDE.md subagent rule updated to match.
Pages: [decisions](decisions.md).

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

## [2026-11-30] build | Upstream `dev` merged into the fork
Merged `JonathanZouari/OwnDesign` `dev` (`265ae5b`): 3D walkthrough, branding preview, plan export spec, CI,
Railway deployment files. One conflict (`wiki/decisions.md`), resolved by keeping both sides. In upstream entries
"the user" means the upstream repository owner; the Railway project and CI secrets they describe are upstream's.
Frontend 57 passed. Backend 22 passed, 78 skipped (no `backend/.env` on this machine), so the API, tenant
isolation and browser journeys were not run here. Pages: [decisions](decisions.md).

## [2026-11-30] security | Review of the upstream merge before pushing to the fork
`security-review` on `origin/main..dd9ce76` with one read-only subagent: no HIGH or MEDIUM finding. Vendored
three.js blobs match `three@0.180.0` on jsDelivr and unpkg by SHA-256. Not checked: this fork's GitHub settings,
live Railway configuration, the pinned action SHAs and the Caddy image digest. Pages: [log](log.md).

## [2026-11-30] plan | Own Railway project for this fork
Approved by the owner: project `owndesign`, environments `dev` (branch `dev`) and `production` (branch `main`),
`backend` and `frontend` in each, keys typed by the owner; `main` fast-forwarded to `dev` (`4aa3760`).
Pages: [decisions](decisions.md), [deployment](deployment.md).

## [2026-11-30] infra | Railway project `owndesign` partly provisioned
A general-purpose agent with the `use-railway` skill created the project and applied settings, domains and
variables; pull-request environments are off. Blocked: Railway has no GitHub access to the repository, so no
branch triggers and no successful deployment; the curl checks were not run. No code changed, so no tests were run.
Pages: [deployment](deployment.md).

## [2026-11-30] test | `owndesign` deployed and checked from outside
After the owner granted Railway access to the repository: branch triggers on all four instances, all deployments
successful. Frontend 200 with headers, `/Dockerfile`, `/tests/`, `/Caddyfile`, `/.dockerignore` 404, `/health`
200, CORS preflight allowed for the own frontend only. Supabase values in `config.js` are still empty. Not checked:
sign-in, data, OpenAI, auto-deploy on push. Pages: [deployment](deployment.md).

## [2026-11-30] infra | Own Supabase project for this fork
Approved by the owner: a new organisation and one project, `owndesign-dev` (EU Central), shared by both Railway
environments for now. All six migrations applied; `supabase config push` set the deployed and local redirect URLs,
minimum password length 8 and email confirmation off (development values, on a publicly reachable site).
The database password was generated and not stored; reset it in the dashboard if needed. Test suites not run.
Security review of the `supabase/config.toml` change is pending; the commit is not pushed yet.
Pages: [deployment](deployment.md), [decisions](decisions.md).

## [2026-11-30] test | `owndesign` connected to Supabase
Both environments: frontend and `/health` 200, `config.js` filled, unknown studio slug returns 404 (database read
works), CORS allows the own frontend. Found and fixed by the owner: leading space in `dev` `SUPABASE_URL`.
Not checked: registration, sign-in, OpenAI. Pages: [deployment](deployment.md).

## [2026-11-30] security | Review of the Supabase auth settings change
`security-review` on `origin/main..f02e9d9` with one read-only subagent: no HIGH or MEDIUM finding. Noted in
[open-items](open-items.md): unverified email shown as client identity. The earlier entry's pending review is done
and the commits are pushed. Pages: [open-items](open-items.md).

## [2026-11-30] build | Mascot on the home page
Requested by the owner: an inline SVG house with a float and blink animation (off under reduced motion) in
`frontend/index.html` and `css/app.css`. A room photo preview page was added and removed on the same branch.
Merged from `feat/photo-preview` into `dev`. Pages: [design](design.md).

## [2026-11-30] security | Review of the mascot change
`security-review` with one read-only subagent on `b0202d8..133b693`: no HIGH or MEDIUM finding. Frontend 57 passed;
backend 22 passed, 79 skipped (no `backend/.env`), including the new browser test. Pages: [log](log.md).

## [2026-11-30] test | Mascot checked on Railway `dev`
Pushed `ce6f779`; the `dev` frontend deployment succeeded. In Chrome at desktop width: mascot visible, both animations
running, no horizontal overflow, no console errors seen after reload. Phone width not checked (the window did not
resize). `production` unchanged. Pages: [log](log.md).

## [2026-11-30] infra | `main` fast-forwarded to `dev`, production checked
At the owner's request `main` moved to `4f01929`. Both production deployments succeeded; mascot visible and animating
in Chrome, no console errors seen; `/health` 200 and a database read works. Suites not rerun (same commit as tested
on `dev`). Pages: [log](log.md).

## [2026-11-30] infra | Fork deployment deleted
Confirmed by the owner: Railway project `owndesign` deleted (marked with removal date 2026-12-02; all four URLs
return 404) and Supabase project `owndesign-dev` deleted. The empty `OWNDESIGN` organisation is left for the owner
to delete in the dashboard. Other projects, the repository and local files untouched. Pages: [deployment](deployment.md).

## [2026-11-30] infra | Railway project removed immediately
At the owner's request the 48-hour grace period was skipped (`projectDelete`); the project is no longer found or
listed. The owner deleted the `OWNDESIGN` Supabase organisation; verified gone. Pages: [log](log.md).
