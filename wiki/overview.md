# Overview

Source: `Interior_Design_AI_PRD_EN.md`, `README.md`.

A multi-tenant web platform where an interior design studio invites clients, and the client and
designer work on the same floor plan. AI assistance comes in later phases.

**Current focus (user decision, 2026-11-19):** a homeowner or new-build buyer designs on their own,
without a studio. The studio features below are built but hidden from the UI for now
([decisions.md](decisions.md)).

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
  10 messages per user per day.
- The client and the studio's designers see the same brief, finishes and moodboard; the conversation is
  private to the user who held it.

## Built: budget and shopping list (2026-11-26, course task)

- One shopping list per project (`budget.html`): editable rows (category, name, room, quantity, unit, unit price),
  line amounts and category totals computed live, never stored.
- The list is received ready-made: a **synthetic** sample of 25 items in ILS, or a CSV file import. Prices are
  labelled non-binding and synthetic.
- Comparison with the budget range of the brief (under, within, over, no budget, currency mismatch; no conversion).
- CSV export (the same format the import reads; example in `frontend/samples/`) and a print view.
- The whole UI is Hebrew, right to left, including the brief, materials and consultant pages; the consultant is
  instructed to answer in Hebrew.

## Deployed (2026-11-30, course task)

Production and dev environments on Railway ([deployment.md](deployment.md)).

## Marble figure on the home page (2026-11-30, live in `dev` and `production`)

A rotating 3D human figure made of marbles (`index.html`). A click sends the marbles toward the viewer and rebuilds
the figure; it stays still under reduced motion.

## Plan export (2026-11-30, branch `feat/plan-export`, not merged)

The editor exports the plan on screen as PNG (A4/A3, 300 DPI), PDF (through the browser's print dialog) or DXF
(R12, centimetres, layers WALLS, OPENINGS, FURNITURE, NOTES). Browser only (`frontend/js/export/`), guests included.
A reduced version of the upstream `specs/plan-export.md`.

## Not built yet

Renderings, dossier,
messaging and tasks, studio branding, invitation emails, per-project team permissions,
rate limiting, subscriptions and credits.

## Next

Per the PRD: renderings, version comparison, dossier and handoff, messaging and
tasks, studio branding ([open-items.md](open-items.md) lists what must be settled before production).
