# Stack Research

**Domain:** Self-hosted virtual tabletop (VTT) for a small group of friends: Tauri 2 desktop client (React SPA; research written for Vue 3, see TL;DR) plus an always-on server for realtime and asynchronous play
**Researched:** 2026-12-15
**Confidence:** MEDIUM-HIGH (versions verified against npm/crates.io registries and official docs on the research date; backend choice is an opinionated architectural call with HIGH confidence on facts, MEDIUM on "best fit")

---

## TL;DR: current stack (2026-12-17; this table wins over the Vue/JS research rows below)

**Current stack (updated 2026-12-17, after Phase 1).** The table below is what the repo actually uses. Exact pinned versions and the approval record live in `.planning/phases/01-mesa-ao-vivo/01-DEPENDENCIES.md` (source of truth: every package is pinned at a "cooldown" version, and any new package needs the author's approval). The sections after this one are the **research snapshot of 2026-12-15**: they were written for a Vue + JavaScript client, and wherever they disagree with this table (Vue, Pinia, Vue Router, `sass-embedded`, plain JavaScript, `packages/shared`, JWT via `jose`, Vitest 4.1 + `@cloudflare/vitest-pool-workers`), this table wins.

| Layer | Pick (in the repo) | One-line why |
|-------|------|--------------|
| Monorepo | npm workspaces: `apps/desktop` (React SPA + `src-tauri`), `apps/server` (Worker), `packages/core` (`@rpg/core`: Zod schemas, rules, permissions, pure functions) | No extra tool; `core` is the anti-lock-in layer shared by client and server |
| Language | **TypeScript** everywhere, `typescript ~6.0.3` (must not move to 7.x) | Compile-time check of the client/server/core contract; types come from Zod (`z.infer`) |
| Desktop shell | **Tauri 2.13** (CLI 2.13.0, `@tauri-apps/api` 2.13.0), NSIS per-user installer built by GitHub Actions | Installable app, Rust side, same SPA for mobile later |
| Frontend | **React 19.3 + Vite 8.4 (`@vitejs/plugin-react`) + Redux Toolkit 2.16 (`react-redux` 9.3) + React Router 8.5** (hash router) | Author's choice for portfolio/jobs (Phase 1 D-01, D-02); slices are thin shells that call `core` |
| Styling | **Tailwind CSS 4.3** (`@tailwindcss/vite`), design tokens as CSS variables; shadcn components copied into `components/ui` (Radix, lucide-react, `cn`) | Tokens swappable at runtime for the per-campaign theme (Phase 5); no CSS-in-JS |
| Backend | **Cloudflare Workers + Durable Objects (SQLite-backed)**: one `TableRoom` per table + one `Directory` | Free plan, never pauses, WebSocket Hibernation, authorization as tested code |
| HTTP routing | **Hono 5.0.0** | Workers-native router + CORS for `http://tauri.localhost` |
| Realtime | Native WebSocket on the server (Hibernation API, single-use 60 s ticket), **`partysocket` 1.3.0** reconnecting client; commands go over HTTP with an idempotent `clientCmdId`, never over the socket | One channel for events and presence |
| Validation | **Zod 4.6** in `packages/core` (jitless) | Runtime validation is the security boundary |
| Auth (today) | Invite code + display name; **opaque device token** (32 random bytes, only the SHA-256 hash stored in `Directory`), kept in Windows Credential Manager via the `keyring` crate in the app and in the browser for the web version | No signup in Phases 1-3. **Replaced by mandatory accounts (e-mail + password, Discord, Google) in Phase 3.1** |
| Tests | **Vitest 5.1** repo-wide + **`@cloudflare/vitest-plugin` 1.11** (renamed successor of `@cloudflare/vitest-pool-workers`) for real Durable Objects and WebSockets; Testing Library + jsdom for React | One Vitest version; the old "Vitest 4.1 only" rule no longer applies |
| Lint/format | ESLint 10 flat config + `typescript-eslint` + `eslint-plugin-react-hooks`/`react-refresh`; Prettier 3.10 | |
| Hosting | **Workers Free plan**, `https://rpgmesa.bsineleck.workers.dev`; the web version is served as static assets by the same Worker (same origin); deploy is manual from the author's machine (`npm run deploy`) | $0; one configuration point for the server URL |
| Distribution | GitHub Releases (public repo `Beawnk/RPGProject`) + `tauri-action` + Tauri updater (from Phase 3) | Free; updater signature is free |
| Async notifications | Discord webhook per campaign (Phase 7) + `tauri-plugin-notification` + tray | Discord reaches phones with zero infra |

---

## Recommended Stack (research snapshot 2026-12-15, written for Vue + JS; versions in 01-DEPENDENCIES.md)

### Core Technologies

| Technology | Version (verified 2026-12-15) | Purpose | Why Recommended | Confidence |
|------------|-------------------------------|---------|-----------------|------------|
| Tauri (crate `tauri`, `@tauri-apps/cli`) | 2.13.1 | Desktop shell (Rust + WebView2 on Windows) | Small binaries, Rust learning on the native side (tray, notifications, updater wiring), official plugins for everything this project needs, iOS/Android targets from the same codebase later. **Do not use `3.0.0-alpha.*`** (exists on npm `next` tag) | HIGH (official release page + crates.io) |
| `@tauri-apps/api` | 2.13.0 | JS bridge to Tauri core | Required by all plugins | HIGH |
| Rust toolchain | stable >= 1.94 (MSVC) | Build Tauri | `tauri-plugin-notification` docs state Rust 1.94+ | HIGH (plugin docs) |
| Vue | 3.5.47 | UI framework | Author's main stack. **Do not adopt 3.6 / Vapor Mode**: still release candidate as of late 2026 | HIGH (npm `latest`); MEDIUM on 3.6 status (blog reports) |
| Vite | 8.4.4 | Dev server + bundler (Rolldown inside) | Tauri's documented frontend path for Vue; Vite 8 is stable since March 2026 | HIGH |
| `@vitejs/plugin-vue` | 6.1.1 | Vue SFC support | Peer range covers Vite 8 | HIGH |
| Pinia | 4.1.0 | Client state | Author's convention (store as thin shell; logic in pure functions). v4 is ESM-only and wants `@vue/devtools-api@^8.2.1` installed alongside | HIGH (npm + GitHub release notes) |
| Vue Router | 5.7.1 | Screens (lobby, campaign table, sheet editor) | Use `createWebHashHistory()` so deep reloads never depend on how the Tauri asset server resolves paths (also safest for mobile later) | HIGH version; MEDIUM on hash-history advice |
| Cloudflare Workers + Durable Objects | runtime managed; `wrangler` 4.173.1 | The always-on server: HTTP API, WebSocket rooms, dice, persistence, alarms | See "Backend decision" below | HIGH (official limits/pricing pages) |
| Hono | 5.0.3 | HTTP routing + CORS + middleware in the Worker | Workers-first, no Node dependencies, tiny. Plain `fetch` handler would also work, but CORS for Tauri origins plus 6-10 routes is where a router pays off | HIGH version; MEDIUM on the v5 changes (not reviewed in depth: read its migration notes in the server phase) |
| Zod | 4.6.7 | Schemas for every client-to-server message and for sheet templates | Server must reject anything malformed; same schemas give the client form validation. Lives in `packages/shared` | HIGH |

### Backend decision: Cloudflare Durable Objects vs PocketBase vs Convex

The requirements that actually decide this: (1) server-side unforgeable dice, (2) GM-only data never leaves the server for player connections, (3) realtime AND async on the same campaign, (4) always-on at ~$0 without pausing, (5) permissions that are easy to debug (the explicit Supabase/RLS pain), (6) learning value, (7) a path for an AI GM in v2.

| Criterion | **Cloudflare Workers + Durable Objects** (recommended) | PocketBase (Go binary + SQLite) on a small VPS | Convex (cloud) |
|-----------|------------------------------------------------------|-----------------------------------------------|----------------|
| Cost for 2-7 users | **$0** (Workers Free) | ~US$2-5/month VPS (Fly.io no longer has a free tier; Hetzner raised prices twice in 2026); Oracle Always Free is $0 but has signup/idle-reclaim friction | $0 on Free plan (1M function calls, 0.5 GB DB, 1 GB egress, "hard resource caps") |
| Pausing / sleeping | Never pauses; objects hibernate and wake on the next request in milliseconds, state is durable | Never pauses (you run it) | Not stated on pricing page; hard caps when exceeded |
| Realtime | Native WebSockets, Hibernation API (idle connections cost nothing) | SSE subscriptions on collections | Reactive queries (excellent DX) |
| Server-authoritative logic (dice) | Plain JS method in the room object, `crypto.getRandomValues` | JS hooks in an embedded ES5-ish VM (goja) or Go extensions | Mutations/actions (TS-first) |
| GM-only data filtering | **Code**: each socket carries `{playerId, role}`; one pure function `viewFor(event, viewer)` decides what each recipient gets. Unit-testable in Vitest | **API rules** (filter expressions per collection): the same "policy" style that made RLS hard to debug | Code in query functions (good) |
| Ops burden | None (no OS, TLS, backups to run) | You own TLS, systemd, backups, upgrades | None |
| Ecosystem risk | Big vendor, proprietary runtime (lock-in) | **Single maintainer; repo archived on GitHub in Oct 2026 and distribution moved to the maintainer's own domain; still pre-1.0 (0.40.x)** | Vendor-managed; self-host exists but needs a server |
| Learning value / portfolio | WebSockets, actor model, SQL, edge deploy: transferable primitives; author already uses Cloudflare Pages | Fast to start, less to learn | Proprietary data model, TS-centric |
| v2 AI GM path | Durable Objects are what Cloudflare's own `agents` SDK (0.36.x) builds on; waiting on an LLM `fetch` does not count as CPU time | Hooks can call HTTP; long calls are awkward in the JSVM | Node actions can call LLMs |

**Recommendation: Cloudflare Workers + Durable Objects.** The deciding factors are (a) authorization lives in ordinary JavaScript functions that the author can read, log and test with Vitest, which directly fixes the RLS complaint, (b) a "one object per campaign" design gives a single-threaded, strongly consistent owner for each table's state: two players clicking "roll" at the same time can never race, and the same object holds the live sockets *and* the async state, so realtime and async are the same code path, (c) it is genuinely $0 and never pauses, and (d) it is a skill that shows well in a portfolio (realtime systems, not CRUD).

**Honest costs of this choice:** vendor lock-in to Cloudflare's runtime (mitigate: keep game rules in `packages/shared` as pure functions, so only the thin transport/storage layer is Cloudflare-specific); auth is DIY (but for friends-only invite codes it is ~100 lines); Cloudflare's docs and examples are TypeScript-first, so the author will translate examples to JS.

**Choose PocketBase instead if** the author wants an admin UI and auth for free on day one and is willing to pay for and maintain a VPS. Accept the API-rules model and the maintainer-risk signal.
**Choose Convex instead if** the author decides to adopt TypeScript and wants reactive queries over hand-rolled WebSocket fan-out.

### Supporting Libraries

| Library | Version | Purpose | When to Use | Confidence |
|---------|---------|---------|-------------|------------|
| `partysocket` | 1.3.0 | Reconnecting WebSocket client (framework-agnostic; works with any WS server, not only PartyServer) | Client side, always: laptops sleep, Wi-Fi drops, Discord-style "reconnecting..." UX | HIGH version; MEDIUM on fit (verify in the realtime phase that it adds nothing PartyServer-specific to the URL) |
| `jose` | 6.3.1 | Sign/verify the device token (HS256 JWT) in the Worker with Web Crypto | Auth: Worker verifies the token statelessly before forwarding the WS upgrade to the room | HIGH |
| `@tauri-apps/plugin-updater` (+ crate) | 2.14.1 | Auto-update from a signed `latest.json` | From the first release you hand to friends (you cannot add an updater retroactively to installs that lack it) | HIGH |
| `@tauri-apps/plugin-process` | 2.4.0 | `relaunch()` after update | With updater | HIGH |
| `@tauri-apps/plugin-notification` (+ crate) | 2.8.1 | Native Windows toast | When the app runs (window visible or hidden in tray). Docs: "Only works for installed apps. Shows powershell name & icon in development." | HIGH |
| Tray icon (Tauri core, `tray-icon` feature) | in `tauri` 2.13 | Keep the app alive in the tray so notifications can fire | Async play phase | HIGH |
| `tauri-plugin-single-instance` | 2.5.5 | Prevent two copies (tray app + user double-clicking the shortcut); forwards deep-link args | With tray and deep links (required on Windows for deep links) | HIGH |
| `@tauri-apps/plugin-deep-link` (+ crate) | 2.6.3 | `rpgmesa://join/CODE` invite links | Invite flow. Note: Discord/WhatsApp only linkify http(s), so pair it with an https landing page served by the Worker | HIGH version; MEDIUM on chat-app linkify behavior |
| `@tauri-apps/plugin-store` (+ crate) | 2.5.1 | Persist device token, server URL, UI prefs in app data | Auth persistence (plain JSON on disk: acceptable for a friends app) | HIGH |
| `@tauri-apps/plugin-autostart` (+ crate) | 2.7.0 | Optional "start with Windows, minimized to tray" | Only as an opt-in toggle; never default-on (Kaspersky/Defender are more suspicious of autostart entries from unsigned apps) | HIGH version; LOW on AV heuristic claim |
| `sass-embedded` | 1.109.0 | SCSS compilation (faster than `sass` in Vite) | Always (author's SCSS + tokens convention) | HIGH |
| `@vue/devtools-api` | 8.2.1 | Peer of Pinia 4 | Install with Pinia 4 | HIGH |
| `keyring` crate | 4.2.0 | OS credential store (Windows Credential Manager) | **v2 only**: storing a GM's own Claude/OpenAI API key on their machine. Not needed in v1 | HIGH version; MEDIUM on v2 design |

**Deliberately NOT in v1:** an ORM (raw `ctx.storage.sql.exec` with a hand-written migrations array keyed on `PRAGMA user_version` is simpler and teaches SQL; Drizzle 0.45 supports Durable Object SQLite if it is ever wanted), PartyServer (0.5.x, nice but an extra abstraction over ~60 lines of Hibernation API code the author should understand), D1 (a second database product: not needed while each campaign lives in its own Durable Object and a single "directory" object holds players/invites).

**Dice engine:** write it yourself in `packages/shared/dice/` as a pure function `roll(notation, rng)` with the RNG injected. Server injects a Web Crypto RNG with rejection sampling (no modulo bias); tests inject a seeded RNG. Supported subset for v1: `NdM`, `+/-` modifiers, keep highest/lowest (`kh`/`kl`, needed for Ordem Paranormal-style "roll N d20, keep best"). This matches the author's rule (business logic in a pure function, tested with Vitest) and is a portfolio piece. Alternative if notation needs explode: `@dice-roller/rpg-dice-roller` 5.5.4 (actively maintained, updated 2026-12-14), but you must confirm it can use a crypto RNG inside workerd before adopting it (LOW confidence it works out of the box).

### Development Tools

| Tool | Version | Purpose | Notes |
|------|---------|---------|-------|
| npm workspaces | built into npm | Monorepo: `apps/desktop` (Vue + `src-tauri`), `apps/server` (Worker), `packages/shared` (Zod schemas, dice, sheet-template logic, `viewFor()` visibility rules) | No new tool to learn (no Turborepo/Nx). `packages/shared` is the anti-lock-in layer |
| `wrangler` | 4.173.1 | Local dev (`wrangler dev` runs workerd + DOs offline), deploy, secrets, tail logs | `wrangler types` generates env types usable from JSDoc |
| Vitest | ~~4.1.12~~ **5.1.2 in the repo** (Phase 1 D-29) | Unit tests | Research-time advice was Vitest 4.1 for `@cloudflare/vitest-pool-workers`; that pool was replaced by `@cloudflare/vitest-plugin`, which supports Vitest 5 |
| `@cloudflare/vitest-pool-workers` | 0.23.0 | Run tests inside workerd with real Durable Objects | Integration tests for the room object (auth, visibility, dice persisted). Pure logic in `packages/shared` tests with plain Vitest |
| ESLint | 10.17.0 + `eslint-plugin-vue` 10.13.0 | Lint | Flat config |
| Prettier | 3.10.3 | Format | |
| GitHub Actions + `tauri-apps/tauri-action` | `@v0` tag | Build Windows NSIS installer, sign updater artifacts, publish Release + `latest.json` on tag push | Secrets: `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (MEDIUM on the exact action tag: check the action README when building the release phase) |

---

## Installation

> Reference only. Per project rules, each dependency is approved by the author before install.

```bash
# Desktop app (apps/desktop)
npm create tauri-app@latest   # template: vue (JavaScript)
npm install vue@^3.5 vue-router@^5 pinia@^4 @vue/devtools-api@^8 zod@^4 partysocket@^1
npm install @tauri-apps/api@^2 @tauri-apps/plugin-updater@^2 @tauri-apps/plugin-process@^2 \
  @tauri-apps/plugin-notification@^2 @tauri-apps/plugin-deep-link@^2 @tauri-apps/plugin-store@^2
npm install -D vite@^8 @vitejs/plugin-vue@^6 sass-embedded vitest@^4.1 eslint eslint-plugin-vue prettier @tauri-apps/cli@^2
# Rust side (inside src-tauri), via the Tauri CLI so capabilities get added:
npm run tauri add updater
npm run tauri add process
npm run tauri add notification
npm run tauri add deep-link
npm run tauri add single-instance
npm run tauri add store
# enable tray: features = ["tray-icon"] on the tauri crate

# Server (apps/server)
npm install hono@^5 jose@^6 zod@^4
npm install -D wrangler@^4 vitest@^4.1 @cloudflare/vitest-pool-workers@^0.23
```

---

## Architecture-relevant stack details (what the roadmap must know)

### 1. Room-per-campaign Durable Object
- `CampaignRoom` (one per campaign, addressed with `idFromName(campaignId)`): SQLite tables for members/roles, sheets, feed events, rolls (immutable), journal entries, clues (personal + shared), GM-only notes. Holds every live WebSocket for that campaign.
- `Directory` (single named instance): players, invite codes, campaign index. Touched only at join/create time, not on the hot path.
- WebSockets accepted with `this.ctx.acceptWebSocket(server)` (Hibernation API) so idle connections, including a tray app connected all day, cost no duration. Per-socket identity stored with `serializeAttachment({ playerId, role })` (max 16 KiB, survives hibernation).
- Do not use `setInterval` in the object: it prevents hibernation. Use **alarms** for timed work (Discord digest, invite expiry).

### 2. Unforgeable dice and hidden rolls
- Client sends **intent**, never numbers: `{ type: 'roll', source: 'sheet', path: 'attributes.forca', idempotencyKey }` or `{ type: 'roll', notation: '2d20kh1+3' }`.
- Server resolves modifiers from the stored sheet, rolls with Web Crypto, writes the row **before** broadcasting, and rejects a repeated `idempotencyKey` (no "roll again until it's good").
- GM hidden roll = `visibility: 'gm'`; reveal flips visibility and re-broadcasts. `viewFor(event, viewer)` (pure, in `packages/shared`) is the only function that decides what a socket receives. GM-only tables are never serialized into player payloads at all.

### 3. Auth for friends (no signup)
- First launch: player types a display name; server creates the player in `Directory` and returns a long-lived device token (JWT signed with a Worker secret via `jose`).
- Join: GM shares an invite code (short, expiring, limited uses) or an https link `https://<worker>/j/<code>` that shows the code and an "Open in app" button (`rpgmesa://join/<code>`).
- Revocation/kick: remove membership in the `CampaignRoom` (every message is checked against membership there). Lost device: GM issues a "reconnect code" for that player.
- No passwords, no email, no OAuth in v1. (Discord OAuth is a natural later upgrade since the group already uses Discord.)

### 4. Tauri-specific networking
- The webview origin is `http://tauri.localhost` on Windows (and `tauri://localhost` on macOS/Linux). The Worker must answer CORS for those origins (Hono `cors()` middleware). WebSocket upgrades are not CORS-checked, but Tauri's CSP `connect-src` must list `https://<worker-host>` and `wss://<worker-host>`. (MEDIUM: verify the exact origin string in the Tauri 2.13 config reference.)

### 5. Notifications for async play (layered)
1. **Discord webhook per campaign (primary, server-side).** GM pastes a channel webhook URL in campaign settings; stored in the room. On "something new for player X", the room schedules an alarm ~1-2 min out and sends one digest message ("Mesa X: 3 novidades, sua vez de agir"). Never include GM-only content. Respect `429` + `retry_after` (published limits vary between sources, about 30/min per webhook; debounce makes this moot).
2. **Native toast via `tauri-plugin-notification`** while the app runs (visible or hidden in tray, kept alive by the persistent WebSocket).
3. **Out of v1:** mobile push (FCM/APNs) for when the app is closed. Discord already covers phones.

### 6. v2 AI GM: what this stack must allow (not designing it)
- The GM role must be a *seat* in `CampaignRoom` (`role: 'gm'`, `kind: 'human' | 'ai'`) so an AI can occupy it.
- LLM calls from a Durable Object are fine: time waiting on `fetch()` is not CPU time; DO CPU limit is 30 s default per request (configurable to 5 min). Free plan allows 50 subrequests per invocation.
- Key custody options to decide in v2: (a) key stays on the GM's machine (`keyring` crate), app calls the LLM and posts narration (AI GM only works while the GM's app runs); (b) key stored encrypted (AES-GCM, Worker secret) in the room so async AI turns work with the GM offline. The stack supports both.
- Long context (100k+ tokens): the room's SQLite already holds the full feed/journal, so summarization/compaction jobs can run as alarms.

---

## Distribution and auto-update (unsigned Windows app)

| Step | Choice | Why | Confidence |
|------|--------|-----|------------|
| Installer | **NSIS** (`-setup.exe`), `installMode: currentUser` | Per-user install, no admin/UAC prompt, and the updater can swap it silently | HIGH (NSIS) / MEDIUM (currentUser as default) |
| Updater signing | `tauri signer generate`, `bundle.createUpdaterArtifacts: true`, `plugins.updater.pubkey` + `endpoints` | Mandatory ("cannot be disabled") and **free**: unrelated to Windows Authenticode. **Back up the private key + password**: losing it means existing installs can never auto-update again | HIGH (official updater docs) |
| Update endpoint | `https://github.com/<user>/<repo>/releases/latest/download/latest.json` (public repo) | Free, generated by `tauri-action`. **If the repo is private this URL 404s without auth**: then serve `latest.json` and the installer from the Worker or R2 instead | HIGH (docs); MEDIUM (private-repo caveat) |
| Windows install mode | `plugins.updater.windows.installMode: "passive"` (default) | Small progress window, no clicks | HIGH |
| Permissions | `"updater:default"` in `src-tauri/capabilities/default.json` | Required in Tauri 2 ACL | HIGH |
| SmartScreen | Expect "Windows protected your PC" on the **first** download from a browser: friends click "More info" then "Run anyway". Write a one-page guide with screenshots | Tauri docs: signing is not required to run; SmartScreen warns on browser-downloaded unsigned files. Updates downloaded by the app itself generally do not carry Mark-of-the-Web | HIGH (first-install warning); MEDIUM (updates not prompting) |
| Antivirus (Kaspersky, Defender) | Budget for false positives on a brand-new unsigned exe that opens network connections. Mitigations: keep the installer name/version stable, submit false-positive reports to Kaspersky and Microsoft, tell friends how to allow it. Do not make autostart default-on | Matches the author's own Kaspersky experience | MEDIUM |
| Paid signing | **Out of scope.** Azure Artifact Signing (ex-Trusted Signing) is US$9.99/month but individual onboarding appears limited to US/Canada; SignPath's free OSS program is a possible future route if the repo is open source | Both unverified for a Brazil-based individual | LOW |

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Durable Objects (room per campaign) | **PocketBase 0.40.x** on a VPS | You want built-in auth + admin dashboard immediately and accept API rules (filter expressions) for permissions plus a monthly VPS bill and ops. Weigh the October 2026 move off GitHub (archived repo, single maintainer, pre-1.0) |
| Durable Objects | **Convex** (cloud) | You decide to adopt TypeScript and prefer reactive queries over a hand-rolled WebSocket protocol; free-plan hard caps are acceptable |
| Durable Objects | **Rust server (Axum 0.8.9 + tokio 1.54 + sqlx 0.9 SQLite)** on a VPS | Later, as a deliberate Rust learning project. For v1 it means writing auth, realtime fan-out, persistence and ops from scratch while still learning Rust, which is a scope risk. Keep v1 Rust learning on the Tauri side |
| Durable Objects SQLite | **Cloudflare D1** | If you later need cross-campaign queries/reporting (e.g. "all rolls by player X across campaigns"). Not needed for v1 |
| Hand-rolled Hibernation API | **PartyServer 0.5.10** | If the room boilerplate grows annoying; it wraps the same API with room routing and lifecycle hooks |
| Own dice parser | `@dice-roller/rpg-dice-roller` 5.5.4 | If notation scope grows (exploding dice, rerolls, pools). Verify crypto RNG support in workerd first |
| Discord webhook | ntfy.sh / Telegram bot | If the group stops using Discord. ntfy public topics are guessable: only with self-hosting or access tokens |
| Plain JavaScript | TypeScript 7 | If the shared protocol becomes large enough that refactors keep breaking the client/server contract. Zod covers runtime; TS would only add compile-time checks |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| Supabase | Author's explicit decision (free-tier pausing/quotas, RLS debugging) | Durable Objects with authorization in code |
| Firebase (Firestore + Functions) | Firestore Security Rules are the same "policy language" debugging problem as RLS; server-side code (Cloud Functions) requires the pay-as-you-go Blaze plan with a card | Durable Objects |
| Client-side dice (any `Math.random()` in the app) | Forgeable by anyone with devtools; violates the core value "dados que ninguém forja" | Server rolls with Web Crypto, client sends intent only |
| Sending full state and hiding GM data in the UI | Anything sent to a player socket is readable in devtools | `viewFor(event, viewer)` on the server; GM-only data never serialized for players |
| Vue 3.6 RC / Vapor Mode | Still pre-release in late 2026; Vue's policy says RCs are not for production | Vue 3.5.x |
| Tauri 3.0 alpha | Alpha; plugin ecosystem targets 2.x | Tauri 2.13.x |
| Free tiers that sleep (Render free web services, etc.) | Cold starts of tens of seconds and dropped WebSockets break live play | Durable Objects (hibernate without dropping connections) |
| Fly.io "free" plan | No longer offered to new accounts; smallest always-on machine is roughly US$2/month plus volume | Workers Free, or a VPS if you go PocketBase |
| `setInterval` / `setTimeout` loops inside Durable Objects | Prevent hibernation, burn the daily duration budget | DO alarms |
| Legacy `ws.accept()` WebSocket API in DOs | Bills duration for the whole time a socket is open | `ctx.acceptWebSocket()` (Hibernation API) |
| MSI (WiX) installer as the update target | Per-machine install needs admin, so every update can trigger UAC | NSIS per-user |
| Private GitHub repo as updater host without a proxy | `releases/latest/download/latest.json` is not publicly reachable | Public repo (portfolio anyway) or serve from the Worker/R2 |
| `quiet` updater install mode | Docs: generally not recommended, only works for user-wide installs or when admin | `passive` |

---

## Stack Patterns by Variant

**If the group mostly plays live (realtime-heavy):**
- Same stack; batch small messages (typing indicators, presence) because a single object is single-threaded (soft limit about 1,000 requests/s, irrelevant at 7 users).

**If the group mostly plays async:**
- Same stack; lean on Discord digests and the tray app. The room object hibernates between moves, costing nothing.

**If mobile arrives (post-v1):**
- Same Vue app inside Tauri mobile; WebSockets and the same server work unchanged. Add push (FCM/APNs) only if Discord notifications prove insufficient.

**If the free plan is ever exceeded (it will not be at 2-7 users):**
- Limits fail closed (errors, no surprise bill). Workers Paid is US$5/month.

---

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| `@cloudflare/vitest-plugin@1.11.1` | `vitest@5`, `wrangler@4.172.1` (same `miniflare`) | Replaces the research-time `@cloudflare/vitest-pool-workers` + Vitest 4.1 pairing |
| `pinia@4.1.0` | `vue@^3.5.11`, `@vue/devtools-api@^8.2.1`, peer `typescript >=5.6.0` | ESM-only. The TS peer is a type-level peer: in a JS project it is just an extra dev dependency npm may install (author approval needed). If that is unwanted, Pinia 3.0.x is the fallback with the same API |
| `@vitejs/plugin-vue@6.1.1` | `vite@^5-^8`, `vue@^3.2.25` | OK with Vite 8.4 |
| `tauri@2.13.1` / `@tauri-apps/cli@2.13.1` / `@tauri-apps/api@2.13.0` | Tauri plugins 2.x | Keep the CLI and core crate on the same minor; plugins track 2.x independently |
| `tauri-plugin-notification@2.8.1` | Rust >= 1.94 | Update rustup before starting |
| `tauri-plugin-deep-link@2.6.3` | `tauri-plugin-single-instance@2.5.5` with its `deep-link` feature | Required on Windows for links to reach the running instance |
| Workers Free plan | SQLite-backed Durable Objects only | Key-value DO storage backend is not available on Free; use the SQL API (also the only one Data Studio can edit) |
| `jose@6.3.1` | Workers runtime (Web Crypto) | No Node polyfills needed |

### Free plan numbers that matter (Cloudflare, verified on official pages)
- Requests: 100,000/day (Workers + DO). WebSocket connect = 1 request; incoming WS messages billed 20:1; outgoing messages and protocol pings free.
- DO duration: 13,000 GB-s/day; hibernating/idle objects are not billed.
- DO SQLite: 5M rows read/day, 100k rows written/day, 5 GB storage per account (per-object cap: 1 GB per FAQ vs 10 GB in table, conflicting, irrelevant at this scale).
- Exceeding a free limit returns errors (no billing); counters reset 00:00 UTC.
- Workers (non-DO) CPU: 10 ms per request on Free (fine for routing/JWT verify); DO CPU: 30 s default per request.

---

## Sources

Verified (HIGH):
- Tauri core and plugin release index: https://v2.tauri.app/release/ (tauri 2.13.1 on 2026-12-12; plugin versions and dates)
- Tauri updater plugin docs: https://v2.tauri.app/plugin/updater/ (mandatory signature, `createUpdaterArtifacts`, `installMode`, static `latest.json`, `updater:default`)
- Tauri notification plugin docs: https://v2.tauri.app/plugin/notification/ (Windows "installed apps only", Rust 1.94)
- Tauri Windows signing docs: https://v2.tauri.app/distribute/sign/windows/ (signing not required to run; SmartScreen on browser downloads)
- Cloudflare DO pricing: https://developers.cloudflare.com/durable-objects/platform/pricing/
- Cloudflare DO limits: https://developers.cloudflare.com/durable-objects/platform/limits/
- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- DO WebSocket Hibernation API: https://developers.cloudflare.com/durable-objects/best-practices/websockets/
- DO free tier changelog (2025-04-07): https://developers.cloudflare.com/changelog/2025-04-07-durable-objects-free-tier
- DO Data Studio: https://developers.cloudflare.com/durable-objects/observability/data-studio
- npm registry metadata (latest versions and peer deps) for vue, vite, pinia, vue-router, vitest, @vitejs/plugin-vue, sass-embedded, hono, wrangler, partyserver, partysocket, all @tauri-apps packages, zod, jose, @cloudflare/vitest-pool-workers, eslint, eslint-plugin-vue, prettier, @dice-roller/rpg-dice-roller, drizzle-orm (queried 2026-12-15)
- crates.io metadata for tauri, tauri plugins, axum, tokio, sqlx, keyring (queried 2026-12-15)
- Pinia releases: https://github.com/vuejs/pinia/releases (v4 ESM-only, devtools-api v8)
- PocketBase releases: https://github.com/pocketbase/pocketbase/releases (v0.40.6, archived, moving to maintainer's domain)
- Convex pricing: https://www.convex.dev/pricing (Free: 1M calls, 0.5 GB, hard caps)

Corroborated by multiple secondary sources (MEDIUM):
- Vue 3.6 still RC: https://blog.openreplay.com/vue-vapor-mode/ , https://dev.to/aloisseckar/new-in-vue-november-2026-4l2m
- Vite 8 stable: https://vite.dev/blog/announcing-vite8
- PocketBase move off GitHub: https://zeli.app/story/50682659 , https://braindetox.kr/en/posts/pocketbase_leaves_github_new_home.html
- Fly.io free tier gone / Hetzner 2026 price increases: https://www.buildmvpfast.com/blog/fly-io-pricing-2026-ram-increase-vs-hetzner , https://northflank.com/blog/hetzner-cloud-server-price-increases
- Updater signature independent of OS code signing: https://stuffbucket.github.io/skills/catalog/tauri-updater/

Single or unofficial source (LOW, verify before relying):
- Azure Artifact Signing individual eligibility: https://learn.microsoft.com/en-us/answers/questions/5810735/cant-create-a-new-trusted-signing-individual-ident
- Discord webhook rate limit (~30/min): https://hookdeck.com/webhooks/platforms/guide-to-discord-webhooks-features-and-best-practices.md
- Tauri `backgroundThrottling` on WebView2: https://v2.tauri.app/release/@tauri-apps/api/v2.3.0/ (WebKit-only at introduction; Windows behavior of a hidden-in-tray webview holding a WebSocket is UNVERIFIED and needs a spike)

---
*Stack research for: Tauri 2 + Vue 3 virtual tabletop with realtime and async play*
*Researched: 2026-12-15*
