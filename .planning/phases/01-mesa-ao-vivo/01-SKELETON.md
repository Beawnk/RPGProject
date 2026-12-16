# Walking Skeleton — RPGProject

**Phase:** 1
**Generated:** 2026-12-15
**Built by:** plans 01-01 (local slice: dependencies, core, Worker + Durable Objects), 01-02 (local slice: React SPA served by the Worker) and 01-03 (deployed server + installed app)

## Capability Proven End-to-End

Quem mestra cria uma mesa digitando só o nome da mesa e o próprio nome, no app instalado ou no navegador, e cai na tela da mesa mostrando "{nome} criou a mesa.", lido do Durable Object da mesa no Worker publicado em `https://rpgmesa.SUBDOMINIO.workers.dev` — e o app lembra quem ela é depois de fechar.

## Architectural Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Client framework | React 19 SPA (no SSR), Redux Toolkit (thin slices over `@rpg/core`), React Router 8 `createHashRouter`, Vite 8 | D-01, D-02, D-03; hash routing works the same in Tauri and on static hosting |
| Styling | Tailwind CSS 4 with UI-SPEC tokens as CSS variables (`@theme inline`), shadcn/ui on Radix, lucide icons; no inline styles, no CSS-in-JS | D-25; tokens let the Phase 5 campaign theme swap colors at runtime |
| Language | TypeScript everywhere, pinned `~6.0.3` (TS 7 breaks typescript-eslint) | D-24, D-29, research Pitfall 1 |
| Desktop shell | Tauri 2, identifier `dev.bea.rpgproject` (permanent), product name "Mesa de RPG" (changeable), NSIS per-user, `core:default` capability only | D-26; identifier names the Credential Manager entry and the WebView2 data folder |
| Server | One Cloudflare Worker `rpgmesa` (Hono 5) serving `/api/*` and the SPA as static assets (same origin for the web) | D-21, D-26; free plan, no Pages project, no CORS for the web |
| Data layer | Durable Objects with SQLite: `TableRoom` (one per table: meta, seats, invites, append-only `events` with server `seq`, `ws_tickets`) and `Directory` (single instance: devices, invite-code index, memberships, table reservations); schema migrations via `_meta.schema_version` | Init decision (DO SQLite); single-threaded room serializes `seq` and capacity checks; declared in wrangler `exports` with `storage: sqlite` (one-way) |
| Event log | Server-assigned `seq`, idempotent commands by `(seat_id, client_cmd_id)`, events store the seat id (not the name), `audience` column prepared for Phase 2 | ROADMAP foundations; Phase 2 adds `visibleTo` without migrating rows |
| Protocol | Commands over HTTP POST (`clientCmdId`), events/presence/seats pushed over a Hibernation WebSocket as `{ v: 1, type, ... }`, validated with Zod on both sides; DO RPC methods return `Result<T>` | Research Patterns 1-2; clean retries and testability |
| Auth | Opaque 256-bit device token (SHA-256 at rest), Bearer header; Tauri stores it in Windows Credential Manager (Rust `keyring` commands), the web in `localStorage` keyed by server host; WebSocket via single-use 60 s tickets | ACCS-03/ACCS-04; no passwords, no Worker secret to manage |
| Shared rules | `packages/core` (`@rpg/core`): pure TS imported as source by client and Worker (limits, text counting, invite rules, `can()`, `mergeEvents`, schemas, error codes) | Author convention: rules in pure functions with Vitest |
| Text | All visible text in pt-BR from `apps/desktop/src/strings.ts`; server sends error codes only; ESLint guard against literal JSX text | PLAT-06 |
| Deployment | Manual `npm run deploy` from the author's machine after `wrangler login`; CI (GitHub Actions, public repo) runs checks and builds the NSIS installer artifact | D-27, D-28 |
| Testing | Vitest 5 with root `test.projects` (core: node; server: `@cloudflare/vitest-plugin` inside workerd; desktop: jsdom + Testing Library) | D-29 |
| Dependencies | Exact cooldown pins (≥ 7 days old) approved by the author, enforced by `npm run check:pins` | D-29 |
| Directory layout | npm workspaces: `packages/core`, `apps/server` (`src/http`, `src/rooms`, `test`), `apps/desktop` (`src/{platform,services,store,routes,features,components/ui,lib}`, `src-tauri`) | Research "Recommended Project Structure" |

## Stack Touched in Phase 1

- [ ] Project scaffold (framework, build, lint, test runner) — plans 01-01 (workspace, core, Worker, test runner) and 01-02 (SPA build, lint guard)
- [ ] Routing — at least one real route (`#/criar`, `#/mesa/:tableId`) — plan 01-02
- [ ] Database — real write (device, table, seat, `table.created` event) and real read (snapshot) in Durable Object SQLite — plan 01-01
- [ ] UI — "Criar mesa" form wired to `POST /api/tables` and the table screen reading the snapshot — plan 01-02
- [ ] Deployment — Worker live on workers.dev and installed NSIS app talking to it — plan 01-03

## Out of Scope (Deferred to Later Slices)

- Whispers, OOC, editing, chapters, `visibleTo` filtering, catch-up by `headSeq`, feed paging/virtualization (Phase 2)
- Seat recovery on another device (Phase 2)
- Dice, `rpgmesa://` deep link, landing page with "Abrir no app", updater, friends installing the app, install guide (Phase 3)
- Character sheets, character name per campaign, choosing a template when creating a table (Phase 4)
- Template editor, campaign theme, light theme (Phase 5)
- Scene, GM secrets, NPCs, initiative, session zero, X-card, co-GM (Phase 6+)
- Journal, clues, async notifications, Discord digest, tray (Phase 7)
- Custom domain, CI deploy with a Cloudflare token, paid code signing, Markdown in messages

## Subsequent Slice Plan

Each later phase adds one vertical slice on top of this skeleton without altering its architectural decisions:

- Phase 2: complete feed (whispers via `audience`/`visibleTo`, OOC, edits, chapters, lossless catch-up by `headSeq`, seat recovery)
- Phase 3: server dice in `core/dice` with idempotent intents, GM secret rolls and requested tests; friends install the app with the updater
- Phase 4: sheet templates (Ordem Paranormal + generic) and click-to-roll from stored sheets
- Phase 5: template editor, JSON import/export, campaign theme over the CSS-variable tokens
- Phase 6: scene, GM secrets and screen, open threads, initiative, session zero, X-card
- Phase 7: journal, clues, "while you were away", Discord digest and tray notifications
