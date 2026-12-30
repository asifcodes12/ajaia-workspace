# Architecture Note — Ajaia Workspace

## Stack decision (and why not the preferred stack)

The brief preferred Next.js + TypeScript + Postgres/Prisma + Auth.js +
Supabase. I deliberately kept **React + Vite (frontend), Node/Express
(backend), SQLite via Node's built-in `node:sqlite`, TipTap editor** because:

- Reviewers must test without paying and without creating external accounts.
  Supabase/Postgres/Auth.js need credentials and hosted setup; this stack
  runs with `npm run install:all && npm run build && npm start`, and deploys
  as **one free service** (backend serves the built frontend).
- The candidate's strongest, explainable stack is React/Node; shipping a
  reliable product in a familiar stack beats a fragile one in a new stack
  under a timebox.
- The backend is layered so storage is replaceable: routes (`src/app.js`) →
  business rules (`src/services/documents.js`) → storage (`src/db/`).
  Moving to Postgres/Prisma touches the db/service layer, not the UI or API
  contract. TypeScript would be the first addition with more time.

## Modules (SOLID)

- `backend/src/db/database.js` — schema, additive migrations, seed data,
  password hashing (scrypt). Single responsibility: storage.
- `backend/src/services/documents.js` — all business rules: ownership,
  sharing/permissions, trash/star/duplicate, comments, versions,
  notifications, activity, presence. No HTTP, no UI concerns.
- `backend/src/middleware/auth.js` — signed session tokens (HMAC, expiry),
  `requireAuth` guard.
- `backend/src/app.js` — HTTP routes, validation, import/export conversion.
- `frontend/src/App.jsx` — screens (auth, dashboard, editor, team,
  settings); `components/Toolbar.jsx` — formatting controls only;
  `api.js` — API client. Each component has one job; formatting commands go
  through TipTap transactions, never direct DOM edits.

## Data model

`users` (profile, theme, notification prefs, reset token), `documents`
(owner, content HTML, trashed_at), `shares` (document+user+role),
`stars`, `doc_opens` (recent), `comments` (parent_id for replies,
resolved flag), `versions` (snapshots), `notifications`, `activity`,
`presence` (heartbeat). Foreign keys with cascade deletes, unique
constraints, indexes on owner/shares/comments/versions/notifications.

## Authorization

Every document operation checks access server-side: owner > editor >
viewer > none. Viewers cannot edit/restore/snapshot (403); only owners
share, trash, restore and permanently delete; outsiders get 404 (documents
cannot be probed by guessing IDs); comments are only visible to people
with document access; users can delete only their own comments.

## Key flows

- **Autosave:** debounced 900ms after typing; status + last-saved shown;
  manual Save button; failures surface as toasts and retry on next edit.
- **Versioning:** on a meaningful change, the previous state is snapshotted
  at most once per minute (autosave does not flood history); manual
  snapshot anytime; restore first snapshots the current state.
- **Import:** client reads the file; server re-validates extension, size
  and (for DOCX) ZIP magic bytes, converts with Mammoth, strips
  scripts/event handlers before storage. TXT/MD conversion escapes HTML.
- **Presence + near-real-time sync:** editor heartbeats every 10s; avatars
  show users seen in the last 30s. The open editor also polls
  `GET /api/documents/:id/version` every 3s (updated_at + SHA-256 content
  hash, access-checked, no full document transfer). If the hash changed
  and the local user has no unsaved edits, the editor refreshes content in
  place with an "Updated by collaborator" toast; if unsaved local edits
  exist, it shows a "newer version available — Reload" banner rather than
  overwriting local work. This is polling sync, **not** CRDT real-time
  sync — there is no keystroke-level merging, and two saves in the same
  moment resolve last-write-wins. Yjs + WebSocket rooms are the documented
  next step; I did not claim realtime I could not test end-to-end.
- **Images & tables:** TipTap Image/Table extensions; images insert by
  URL or file upload (type/size validated client-side, max 2 MB, stored
  embedded as data URLs in the document HTML so they persist with the
  document and need no file-storage service). Markdown export renders
  tables as pipe tables and URL images as `![alt](src)`; embedded images
  are noted as placeholders instead of dumping base64 into the .md file.
  Plain-text export strips image syntax.
- **Password reset:** token + 1-hour expiry implemented; with no email
  service in the free deployment, the token is shown in the UI and labelled
  simulated. Wiring an email provider is a small, contained change.
- **Export:** server-side Markdown/text generation from stored HTML; PDF
  via a print stylesheet that prints only the document paper.

## Prioritized vs deprioritized

Prioritized depth: permissions correctness, editor quality, comments,
versions, notifications, import validation, tests. Deprioritized honestly:
CRDT realtime sync, hosted Postgres durability, server-side PDF rendering,
contextual (text-anchored) comments, pagination (workspace scale is small).

## With another 2–4 hours

Yjs realtime collaboration with awareness, Postgres + Prisma migration,
email provider for reset/invites, text-anchored comments, Playwright E2E
suite, TypeScript conversion of the service layer.
