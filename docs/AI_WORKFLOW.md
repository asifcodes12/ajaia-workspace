# AI-Native Workflow Note

## Tools used

- **Muse (AI assistant)** as pair-programmer throughout: research,
  architecture options, code generation, UI design iterations, tests,
  documentation.
- The product itself was built phase by phase (see git history): setup →
  backend → frontend → docs → professional UI redesign → backend expansion
  (auth/comments/versions/notifications) → workspace UI → tests/docs.

## Where AI materially sped up work

- Scaffolding the full stack (Express API, SQLite schema, React screens)
  and the TipTap editor integration.
- Generating the design system (sidebar shell, cards, editor paper,
  dark mode) and iterating on it from screenshot feedback.
- Writing the automated test suite and the seed data.
- Drafting README / architecture / submission documents from the actual
  implemented behaviour.

## What I changed or rejected

- **Rejected the heavier preferred stack** (Next.js + Postgres + Supabase +
  Auth.js): it needs external accounts/credentials and risks an untestable
  deployment for reviewers. Kept React/Express/SQLite — free, one service,
  explainable — and documented the tradeoff instead of faking it.
- **Rejected claiming real-time collaboration:** AI suggested Yjs/CRDT;
  without time to test multi-session sync properly, I shipped honest
  presence polling and documented the limitation.
- **Rejected UI tech labels:** an early build showed database/tech names in
  the interface; removed — users see product language, tech lives in docs.
- **Rejected a plain first UI** after screenshot review ("too basic"):
  redesigned to a SaaS shell with sidebar, templates, hero, panels.
- **Changed password storage** from plain SHA-256 to salted scrypt, keeping
  backward verification for existing local databases.
- **Changed delete** from immediate permanent delete to trash/restore/
  permanent-delete with confirmation dialogs.

## How correctness was verified

- Automated tests (`npm test`, 8 tests) covering auth hashing, CRUD,
  sharing permissions (viewer 403, editor edits, outsider blocked, revoke),
  trash/star/duplicate/recent/search, comments/replies/resolve, version
  restore, upload validation incl. fake-DOCX rejection, and the
  forgot/reset flow over HTTP.
- Live API verification against a running server: login, seeded documents,
  shared view, comments, versions, notifications, presence, real `.docx`
  import (converted content checked), viewer edit blocked with 403,
  Markdown export, frontend served by the backend.
- Production frontend build verified clean; the app was also run locally by
  the candidate (login, dashboard) and UI issues from screenshots were fixed
  and re-verified.
- Security checks: server-side authorization on every document route,
  upload type/size/magic-byte validation, HTML escaping/sanitizing on
  import, no secrets in frontend code, `.env.example` only.
