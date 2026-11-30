# Overview

Source: `Interior_Design_AI_PRD_EN.md`, `README.md`.

A multi-tenant web platform where an interior design studio invites clients, and the client and
designer work on the same floor plan. AI assistance comes in later phases.

## Built: Phase 1

- A designer signs up and opens a studio. One studio per owner.
- A client enters through the studio link, a personal invite link, or as a guest. The client portal
  (`entry.html`) offers guest or account access, and the wizard or a blank canvas as a starting point.
- A guided wizard builds the apartment from rooms and dimensions.
- A 2D editor (SVG): walls, partitions, doors, windows, generic furniture, undo/redo, pan/zoom, keyboard use.
- Every save adds an immutable version tagged `client` or `designer`.
- A guest's plan stays in the browser until they register and save.
- The studio dashboard (`studio.html`) shows metrics, project cards with a plan thumbnail, search,
  the studio link, invites and recent activity.
- One studio cannot see another studio's data ([security.md](security.md)).

## Built: Phase 2

- Design brief per project: styles (up to 5), colours, budget range and currency, household, lifestyle,
  needs, fixed constraints, existing items to accommodate (`design.html`).
- Finish selections per room and surface (floor, walls, ceiling, cabinets) from a fixed catalog of styles
  and materials.
- Inspiration and existing-item images (JPEG, PNG, WebP, 5 MB, 30 per project) in private storage, shown
  through short-lived signed URLs, and a moodboard of images, styles and materials with notes and order.
- AI consultant (`consultant.html`): OpenAI `gpt-5-mini`, answers from the project's brief, finishes and
  plan summary, recommends only and never edits the plan. One private conversation per user and project,
  30 messages per user per day.
- The client and the studio's designers see the same brief, finishes and moodboard; the conversation is
  private to the user who held it.

## Built: Product catalog and favorites

Source: a separate catalog-feature PRD (outside this repository, see `decisions.md`), not the
main `Interior_Design_AI_PRD_EN.md` phases.

- A shared, synthetic product catalog (`products.html`): 85 demo products across 6 categories
  and 17 types, free-text search, category/type/price filters, product detail and a same-type
  comparison of 2-4 products. Clearly marked as demo data.
- A shared, per-project favorites list (`favorites.html`): add/remove, change quantity, and the
  client's approval; a quantity change on an approved favorite returns it to pending. Two totals:
  all favorites, and approved only, both computed on the server.
- Deployment files for Railway exist (`wiki/deployment.md`); the Railway project and environments
  themselves are not created yet.

## Preview only

- Studio branding (`branding.html`): logo and three colours applied to a sample client entry page in the
  browser. Nothing is saved, nothing reaches real client pages, and the page is not linked from the app.

## Built: 3D walkthrough

- A first-person walkthrough of the plan, opened from the editor, including unsaved drafts. View only.
- Keyboard (any layout), drag to look, and on-screen buttons. Walls and windows block, doorways let through.
- Heights are assumed, because the plan stores none ([architecture.md](architecture.md)).

## Built: landing page figure

- A decorative canvas in the hero of `index.html`: a figure walking in place, drawn from marbles, that falls
  apart and gathers again every ten seconds or so. Static under reduced motion ([open-items.md](open-items.md)).

## Not built yet

Renderings, budget, dossier, messaging and tasks, saved and applied studio branding, invitation emails,
per-project team permissions (the app is deployed — twice, in two separate Railway projects, see
[deployment.md](deployment.md); one gives `production` its own Supabase project, the other still
shares `dev`'s), rate limiting, subscriptions and credits.

## Next

Per the PRD: renderings, version comparison, budget and shopping list, dossier and handoff, messaging and
tasks, studio branding ([open-items.md](open-items.md) lists what must be settled before production).
