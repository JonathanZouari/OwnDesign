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

