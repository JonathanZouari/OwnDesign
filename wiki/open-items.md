# Open items

Remove an item when it is resolved and note the resolution in [log.md](log.md).

## Needs a product decision

- **Deleting a client account** also deletes their projects, including versions a designer saved. The PRD leaves retention open.
- **Invites** never expire and are not bound to the invited email address.
- **Product name.** "ATELIER" comes from Stitch; the PRD says undecided.
- **PRD text** still says "no paid API", which the OpenAI decision overrides.
- **PRD 3.3** still excludes interactive 3D navigation, which the walkthrough decision overrides.
- **Which Railway deployment is canonical.** `ATELIER` (this session) and `atelier` (another contributor) both deploy this app independently, in different regions, with different frontend servers, and only one carries `OPENAI_API_KEY`. Nothing points users or CI at one over the other yet — see [deployment.md](deployment.md).

## Phase 2 gaps

- **Consultant retention and consent.** Conversations are kept without an expiry or a delete action; the brief and plan text go to OpenAI. A privacy notice and a retention rule are needed before production.
- **Spend and storage budgets.** The message cap is per user only; there is no per-studio or global ceiling, no per-studio storage quota (20 projects x 30 images x 5 MB per account), and nothing limits studios per user beyond one owned studio.
- **Thread pool.** The consultant call is synchronous and holds a worker for up to 30 s; many parallel requests could starve other routes. Move to an async client and an in-flight limit.
- **Orphaned image files.** Files of a deleted project or user are queued in `storage_deletions` and removed only the next time an asset is deleted. Needs a scheduled drain.
- **Delete-then-insert saves** of finishes and the moodboard are not atomic.
- **Studio dashboard** does not link project cards to the brief, finishes or moodboard; designers reach them through the editor.
- The editor has no link to the Phase 2 pages at 767 px and below.

- **Hardening (frontend review).** `safeImageUrl` accepts any http(s) host; restrict it to https and the storage origin, with a matching `img-src`.

## Studio branding

`branding.html` is a browser-only preview. Still needed: storage and a table for the logo and colours,
owner-only write endpoints with server-side image and colour validation, a tenant-isolation test, applying
the theme on the pages that show the studio, a link from the dashboard, and browser journeys.

From the review of pull request #8, not fixed: the contrast check accepts colours whose derived tokens fail
4.5:1 (text `#747474` on white passes, but the muted text it produces is 3.19:1), which matters once the check
decides what may be saved; the preview holds a second `h1` and a button and link that do nothing; the status
line is rewritten on every colour-picker move; a chosen logo has no pixel-size limit.

## 3D walkthrough gaps

- No collision with furniture, no ceiling, no catalog materials or colours.
- Each box is its own draw call; the largest plans the server accepts may be slow, especially on phones.
  Instancing would fix it. Frame rate on real phones is unmeasured.
- A lost WebGL context is not handled: leave the view and open it again.
- Possibly stuck walking on macOS if a key is released while Cmd is held (unverified).
- From the review of pull request #14, not fixed: holding W or D while leaving the 3D view can pick the wall or
  door tool (key repeat reaches the editor's shortcuts); the oversized-plan guard counts wall cuts, not boxes,
  so the largest legal plan is slow; a failure after the WebGL renderer is created leaks its context and is
  reported as "no WebGL"; if closing the view throws, the editor behind it stays inert; a furniture type named
  `constructor` gives a broken box (`Object.hasOwn` fixes it).

## Later phases with a Stitch screen waiting

Studio branding, project dossier and export, 3D renderings: designs are in
`design/stitch/` ([design.md](design.md)). Each is built as a real feature in its own phase.

## Landing page figure

`frontend/js/marble-walker.js`, `frontend/js/pages/home.js`.

- The near arm is hard to tell from the torso (two close terracottas); marbles do not collide, so they overlap
  on the floor; on a phone the figure is small (marbles of about 3 px).
- A change of device pixel ratio (browser zoom, another monitor) leaves the canvas blurry until a resize.
- The browser journey checks 1280 x 720 and 375 x 812 only; a 375 x 667 phone and the 760 to 1050 px range
  were not looked at. The highlight on a marble uses white and black overlays, not tokens.

## Before production

- Turn email confirmation on and configure SMTP. While it is off, someone can register with another person's address and it is shown to the designer as the client's email.
- Rate limiting on the API.
- `connect-src` in the content security policy, per environment. On the `atelier` deployment the
  static host now sends headers (`frontend/Caddyfile`), so it can go there with the API and
  Supabase origins from the service variables; the `ATELIER` deployment's `server.js` sends no
  headers of its own, so this still needs doing via the pages' own CSP meta tag there.
- Sign-out does not invalidate an already issued token before it expires.
- **Railway: the two Supabase projects' auth redirect settings still point at `localhost:5500`** (`supabase/config.toml`'s dev defaults), not the real Railway frontend domains — `wiki/deployment.md`.
- **`production` does not run this feature yet**: it tracks `main`, and `main` has not had `dev` merged into it (the user has not asked for that merge) — `wiki/deployment.md`.

## Product catalog and favorites gaps

- **Only one generic product image** for all 85 products, by design for this version; swapping a product's `image_url` needs no schema change (`wiki/architecture.md`).
- **No admin interface for the catalog**: adding, editing or retiring a product means a new migration.
- **This session could not run the integration or E2E tests** for the feature (`backend/tests/test_products.py`, and the E2E journeys still to write) because `backend/.env` is not present in this checkout; only `backend/tests/test_geometry.py` and the new `backend/tests/test_favorites_math.py` (pure cost/rounding logic) actually ran here. The integration suite is written and should be run wherever a configured `backend/.env` exists before this feature is relied on. See `wiki/testing.md`.
- **No browser E2E coverage yet** for the catalog/favorites user journeys (search, filter, compare, add, approve, quantity-change-resets-approval, isolation) — the acceptance scenarios were checked by code review and the integration tests' logic, not by a running browser.

## Deployment

See [deployment](deployment.md).

- **A separate Supabase project for production.** Both Railway environments use the dev project, which
  CI and local runs also write to. No real users before this is done; it comes with email confirmation, SMTP
  and the deployed URLs (exact, no wildcards) in `supabase/config.toml`, which today lists localhost only.
- **"Wait for CI" is off**, so a push to `dev` or `main` deploys untested code. Turn it on once the CI
  `backend` job is green, and protect `main`.
- **Service settings are not versioned.** Move them to `.railway/railway.ts` (Railway's infrastructure as code).
- `/docs`, `/redoc` and `/openapi.json` are public on the deployed backend.
- Rate limiting, when it comes, must take the client address from Railway's proxy header.
- The backend starts and reports healthy with placeholder or wrong Supabase values; nothing checks them at boot.

## CI

- **The CI secret key is not set yet**, so `backend` fails in its first step. The user creates a secret key named `ci` in Supabase and stores it as `SUPABASE_SECRET_KEY` in the environment `ci`.
- Make the check required on `main` after some stable runs.
- A separate Supabase project for CI: today CI and local runs share the dev project and delete each other's test accounts.
- Repository settings: allow-list the three actions and require pinning by hash.
- Smaller review notes, not done: the guard step reads the secret values where a presence flag would do; a failed assertion can print a test account's email or part of a token; lint, type check and coverage are not in CI.

## Smaller

- Below 1200 px the sidebar is hidden, so the dashboard's in-page section links are not reachable there.
- The wizard replaces an unsaved draft after a notice only; the portal's blank canvas asks first.
- The dashboard lists every project of the studio on one page; there is no paging yet.
- The dashboard's "no match" message is shown by un-hiding it, which some screen readers announce unreliably.
- `.area`, `.version` and `.wide` are global classes in `app.css` and are easy to collide with.
- Audit event ids are one sequence across all studios, so a member can infer overall event volume.
- Fonts load from Google, which exposes the visitor's IP address to Google.
- The editor's sign in/out button is hidden on phones.
- The coordinate limit is enforced in the editor only by clamping the view.
- Two adjacent rooms from the wizard produce two overlapping walls.
- Commit author address in the published history is the user's personal one (published by the user's choice).
- `.product-card`, `.detail-image` and `.compare-thumb` in `app.css` duplicate styling already defined by `.card` and the `.asset img`/`.preview` image-placeholder pattern, instead of composing those classes. Found by code review; left as a cosmetic cleanup, not fixed.
