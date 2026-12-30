# Submission — Ajaia Workspace

## Project

**Ajaia Workspace** — collaborative document platform: create, edit
(rich text), import (.txt/.md/.docx), share with owner/editor/viewer
permissions, comment, version history, notifications, presence, export,
dark mode. React + Vite frontend, Express API, SQLite persistence, TipTap
editor. Deployed free on Vercel (static frontend + serverless Express
API), no paid dependencies, no card required.

## Included in this package

- `frontend/` — React + Vite source (auth screens, dashboard, editor,
  comments/version panels, team, settings)
- `backend/` — Express + SQLite API source; automated tests in `backend/test/`
- `api/index.js` + `vercel.json` — Vercel serverless entry and routing
- `README.md` — overview, setup/run, env vars, demo credentials, limitations
- `docs/ARCHITECTURE.md` — architecture, decisions, tradeoffs
- `docs/AI_WORKFLOW.md` — AI tools, what was changed/rejected, verification
- `SUBMISSION.md` — this file
- `live-url.txt` — live deployment URL (**add after deploying**)
- `walkthrough-video.txt` — 3–5 minute walkthrough video URL (**add after recording**)
- `screenshots/` — UI screenshots (**add if time permits**)

## Live product

- URL: _PASTE LIVE URL HERE after Vercel deployment_
- Demo credentials: asif@ajaia-docs.app / asif1234 ·
  sara@ajaia-docs.app / sara1234 · ahmed@ajaia-docs.app / ahmed1234
- Local run: `npm run install:all && npm run build && npm start`
  → http://localhost:4000 (Node 22+)
- Tests: `npm test` (8 tests)

## Completed features

Auth (signup/login/forgot/reset/profile/settings/change password);
dashboard (Home/My/Shared/Recent/Starred/Trash/Team/Settings, templates,
activity, grid/list, sort, search title+content+owner); document CRUD,
duplicate, star, trash/restore/permanent delete; rich-text editor
(bold/italic/underline/strike/highlight/headings/alignment/lists/quote/
divider/links, images by URL or upload, tables with row/column controls,
autosave + manual save, word/char count); import
.txt/.md/.docx with server validation + drag-and-drop; sharing with member
search and server-enforced owner/editor/viewer permissions; comments with
replies and resolve/reopen; version history with preview/restore;
notifications + activity feed; presence avatars + 3s polling sync with
reload banner (not CRDT); export
Markdown/text/PDF-print/copy; dark mode; seeded realistic data.

## Partially completed / known limitations

- Real-time co-editing: polling sync only (3s version poll, auto-refresh
  or reload banner), no CRDT/keystroke-level sync; simultaneous saves
  are last-write-wins.
- Password-reset email is simulated (token shown in UI, labelled) — no
  email service in the free deployment.
- SQLite on Vercel lives in ephemeral `/tmp`: resets on cold
  starts/redeploys and is not shared between serverless instances
  (seed data recreates automatically).
- PDF export via browser print view, not a server renderer.
- Stack is React/Express/SQLite rather than Next.js/Postgres/Supabase —
  deliberate free/reviewer-testable choice, documented in ARCHITECTURE.md.

## Future improvements (next 2–4 hours)

Yjs realtime collaboration, hosted Postgres, email provider for
reset/invites, text-anchored comments, Playwright E2E, TypeScript.

## Walkthrough video outline (3–5 min)

1. Product overview + sign in as Asif.
2. Dashboard: sidebar sections, templates, search, activity.
3. Create/edit a document: formatting, autosave, word count.
4. Import a .docx file; export Markdown.
5. Share with Sara as viewer; sign in as Sara — read-only Shared With Me.
6. Comments + reply + resolve; version history preview/restore.
7. Notifications, presence avatars, dark mode, settings.
8. Architecture decisions, AI workflow, honest limitations.
