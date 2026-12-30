# Ajaia Workspace — Collaborative Document Platform

A modern collaborative workspace where teams create, edit, organize, share and
manage documents — built for the Ajaia AI-Native Assessment. Inspired by
Google Docs / Notion / Linear, with its own identity.

**Live URL:** _to be added after deployment (see SUBMISSION.md)_
**Walkthrough video:** _to be added (see SUBMISSION.md)_

## Features

- **Auth** — sign up, sign in, forgot/reset password, profile & settings,
  change password, protected routes, salted scrypt password hashing,
  signed session tokens with expiry
- **Dashboard** — Home, My Documents, Shared With Me, Recent, Starred,
  Trash, Team Members, Settings; templates; recent activity; grid/list view;
  sort by name / last modified / owner; global search across title, content
  and owner
- **Documents** — create, rename, duplicate, star, trash / restore /
  permanently delete, autosave (debounced) + manual save, last-saved time
- **Rich text editor (TipTap)** — bold, italic, underline, strikethrough,
  highlight, H1–H3, alignment, bulleted/numbered lists, blockquote, divider,
  links, undo/redo, word & character count, keyboard shortcuts
- **Import** — `.txt` / `.md` (max 1 MB) and `.docx` (max 2 MB, converted
  with Mammoth, sanitized) via file picker or drag-and-drop; type and size
  validated on the server; imported files become editable documents
- **Sharing & permissions** — owner / editor / viewer, member search,
  change role, revoke; enforced on the server (viewers get 403 on edit,
  outsiders cannot see the document at all)
- **Comments** — add, reply, resolve/reopen, delete own comments
- **Version history** — automatic snapshots on meaningful edits (throttled),
  manual snapshot, preview, restore
- **Notifications & activity** — share/comment/permission notifications,
  unread badge, mark read; workspace activity feed
- **Images & tables in the editor** — insert image by URL or upload an
  image file (PNG/JPG/GIF/WebP/SVG, max 2 MB, embedded in the document);
  insert a 3×3 table and add/delete rows and columns from the toolbar
- **Presence + near-real-time sync** — collaborator avatars for people
  viewing the same document (heartbeat polling), and the open editor polls
  the document version every 3 seconds: a collaborator's saved changes
  refresh in place when you have no unsaved edits, or show a
  "newer version — Reload" banner when you do (see limitations)
- **Export** — Markdown, plain text, PDF via print view, copy content
- **Dark mode** — persisted per user; responsive layout; toasts, skeletons,
  empty states, confirmation dialogs

## Test accounts (seeded, with sample documents/comments/versions)

| Name | Email | Password |
|---|---|---|
| Asif Ali | asif@ajaia-docs.app | asif1234 |
| Sara Khan | sara@ajaia-docs.app | sara1234 |
| Ahmed Raza | ahmed@ajaia-docs.app | ahmed1234 |

Reviewer flow: sign in as Asif → open "Q1 Product Launch Brief" (shared with
Sara as editor, has comments + version history) → Share "Welcome to Ajaia
Workspace" with Sara as viewer → sign in as Sara → it is under
**Shared With Me** and read-only.

## Run locally

Requirements: Node.js 22+ (built-in `node:sqlite`, no native builds, no
external services or paid dependencies).

```bash
npm run install:all      # install backend + frontend dependencies
npm run dev:backend      # terminal 1 -> API on http://localhost:4000
npm run dev:frontend     # terminal 2 -> app on http://localhost:5173
```

Production (single service — backend serves the built frontend):

```bash
npm run build
npm start                # http://localhost:4000
```

Environment variables (see `.env.example`): `AUTH_SECRET` (long random
string in production), `PORT` (default 4000), `DB_PATH` (optional SQLite
file location). The database is created and seeded automatically on first
run — no migration or seed command needed.

## Tests

```bash
npm test
```

8 automated tests: password hashing, document CRUD, sharing permissions
(viewer blocked, editor edits, outsider blocked, revoke), trash/restore/
star/duplicate/recent/search, comments + replies + resolve, version
snapshot + restore, Markdown conversion/escaping, and API-level signup,
protected routes, upload validation, DOCX magic-byte check and the
forgot/reset password flow.

## Deploy (Vercel, free tier — no card required)

The repo is Vercel-ready: `api/index.js` exports the Express app as a
serverless function and `vercel.json` routes `/api/*` to it while serving
the built frontend (`frontend/dist`) as static files.

1. Push this repo to GitHub.
2. Vercel → Add New Project → import the repo.
3. Framework Preset: **Other**. Root Directory: **`./`** (repo root).
4. Build Command and Output Directory are read from `vercel.json`
   (`npm install && npm run install:all && npm run build` →
   `frontend/dist`); leave the dashboard fields on their defaults/overrides
   off so the file wins.
5. Environment variable: `AUTH_SECRET` = any long random string.
6. Deploy. Node 22+ is selected via `engines` in `package.json`
   (needed for the built-in `node:sqlite`).

On Vercel the SQLite database lives in `/tmp`, which is ephemeral: data
resets on cold starts/redeploys and the seeded accounts/documents are
recreated automatically. That is fine for reviewer testing; a hosted
Postgres would be the production upgrade.

Alternative: any Node host (e.g. Render) with build
`npm run install:all && npm run build` and start `npm start`.

## Known limitations (honest)

- **Stack choice:** React+Vite + Express + SQLite instead of
  Next.js/Postgres/Supabase/Auth.js — chosen so reviewers can run and deploy
  it free with zero external accounts or credentials; one deployable
  service. The service layer is storage-agnostic, so Postgres is a contained
  swap. See `docs/ARCHITECTURE.md`.
- **Real-time editing:** this is polling sync, not CRDT. Presence is
  heartbeat polling (avatars update every 10s) and the editor polls the
  document version (updated_at + content hash) every 3s. A collaborator's
  saved changes auto-refresh if you have no unsaved local edits; if you do,
  a banner offers Reload instead of overwriting your work. Simultaneous
  keystroke-level sync (Yjs/CRDT) is not implemented, and if two people
  save at the same moment the later save wins (last-write-wins).
- **Password reset email:** no email service is configured, so the reset
  token is shown in the UI and labelled as simulated instead of emailed.
- **SQLite on Vercel** lives in ephemeral `/tmp`: data resets on cold
  starts/redeploys; seeded accounts and sample data are recreated
  automatically. Different serverless instances do not share one file, so
  a document created in one session may not appear in another.
- **PDF export** uses the browser print view rather than a server renderer.

## Project structure

```
frontend/   React + Vite app (auth, dashboard, editor, panels, settings)
backend/    Express API — src/db (SQLite schema+seed), src/services
            (business rules/permissions), src/middleware (auth),
            src/app.js (routes), test/
docs/       ARCHITECTURE.md, AI_WORKFLOW.md
```

See `docs/ARCHITECTURE.md` for design decisions and tradeoffs, and
`docs/AI_WORKFLOW.md` for how AI tools were used.
