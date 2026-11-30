# Open items

Remove an item when it is resolved and note the resolution in [log.md](log.md).

## Needs a product decision

- **Deleting a client account** also deletes their projects, including versions a designer saved. The PRD leaves retention open.
- **Invites** never expire and are not bound to the invited email address.
- **Product name.** "ATELIER" comes from Stitch; the PRD says undecided.
- **PRD text** still says "no paid API", which the OpenAI decision overrides.

## Phase 2 gaps

- **Consultant retention and consent.** Conversations are kept without an expiry or a delete action; the brief and plan text go to OpenAI. A privacy notice and a retention rule are needed before production.
- **Spend and storage budgets.** The message cap is per user only; there is no per-studio or global ceiling, no per-studio storage quota (20 projects x 30 images x 5 MB per account), and nothing limits studios per user beyond one owned studio.
- **Thread pool.** The consultant call is synchronous and holds a worker for up to 30 s; many parallel requests could starve other routes. Move to an async client and an in-flight limit.
- **Orphaned image files.** Files of a deleted project or user are queued in `storage_deletions` and removed only the next time an asset is deleted. Needs a scheduled drain.
- **Delete-then-insert saves** of finishes and the moodboard are not atomic.
- **Studio dashboard** does not link project cards to the brief, finishes or moodboard; designers reach them through the editor.
- The editor has no link to the Phase 2 pages at 767 px and below.

## Budget and shopping list

- Printing was checked only by print emulation, not on a real printer or PDF; screen reader announcements,
  Firefox, Safari and touch devices were not checked.
- If a timed-out save did reach the server and the user edits before retrying, the conflict dialog appears.
- A retry of an already stored list writes no audit event, so a save whose audit write failed stays unaudited.
- Pull request #33 (the English budget branch) has none of these fixes.

## Plan export

- Not built from the upstream spec: choosing a saved version, and an audit event per export.
- The DXF was not opened in AutoCAD or checked with a CAD library; exported files were not inspected by eye.
- DXF walls are separate rectangles per piece, so they overlap at corners.
- The `security-review` skill was not run on the export code, which is in production.
- The editor scrolls sideways at 320 and 375 px (also on `dev` before this change).

## Interface

- File fields have a custom Hebrew button; dragging a file onto them no longer works.
- API error text is English on the server; pages show Hebrew chosen by status.

## Later phases with a Stitch screen waiting

Studio branding, project dossier and export, 3D renderings: designs are in
`design/stitch/` ([design.md](design.md)). Each is built as a real feature in its own phase.

## Deployment (live since 2026-11-30)

The site is public, so the items under "Before production" are now open risks.

- `dev`, `production` and local test runs share one Supabase project and its data.
- Anyone can register: email confirmation is off and there is no rate limit.
- The deployment commits were not reviewed by the code or security review agents, nor by the `security-review`
  skill; they went to `main` after a manual read and a secret scan (to save time during a lesson).
- The OpenAI key is live on both public sites. The only ceiling in the app is the per-user daily message cap;
  anyone can open more accounts. A spending limit on the OpenAI account was not verified.
- A real password reset email was not sent against the Railway addresses.
- During the 2026-11-30 session `main` was several times pushed while the full backend suite was still running,
  and the suite has not run on `79c2c85` (plan export).

## Before production

- Turn email confirmation on and configure SMTP. While it is off, someone can register with another person's address and it is shown to the designer as the client's email.
- Rate limiting on the API.
- `connect-src` in the content security policy, per environment.
- Sign-out does not invalidate an already issued token before it expires.
- A signed-in user can set a new password (`auth.html?mode=reset`) without entering the current one. Consider Supabase's "secure password change" (reauthentication) before production.
- Production `site_url` in `supabase/config.toml` is still `localhost` (the redirect allowlist has the Railway addresses).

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

## PDF import

- The drawing stays in this browser only (IndexedDB). Server storage (private Supabase Storage) so it follows the account across devices.
- Imported drawings are not removed from IndexedDB on sign-out or project deletion (shared-computer privacy).
- Detection on real drawings: about 80 % of walls found; the scale suggestion proposed 1:20 for a sheet that is
  really 1:50 (scale from dimension labels is not built); furniture identification is weak (about a quarter to a
  third correct); a title block with no frame or table needs the manual plan area.
- Curved walls, doors and windows are not detected.
