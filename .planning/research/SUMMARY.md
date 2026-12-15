# Project Research Summary

**Project:** RPGProject
**Domain:** Narrative-first virtual tabletop (theater of the mind) + play-by-post for a small friends group: Tauri 2 desktop client (Vue 3 SPA) + always-on server, live and async play, human GM in v1, AI GM (GM's own API key) in v2
**Researched:** 2026-12-15
**Confidence:** MEDIUM-HIGH (patterns HIGH; backend "best fit" MEDIUM and still an open decision for the author)

## Executive Summary

This is not a Roll20/Foundry clone. It is a narrative table closer to Alchemy RPG + Storium + a Discord dice bot: a typed session feed, dice nobody can forge, data-defined system sheets, GM secrets, a session journal and clue boards, all usable by beginners who do not know dice notation. Maps, tokens, fog, voice, rules automation and scripting are deliberate non-goals. The four research files converge strongly on how such a product must be built: the **server is the only authority** for dice, visibility, permissions and ordering; the client sends intents, never numbers. Each table (campaign) has **one append-only, server-sequenced event log**: live play is "push new events now", async play is "fetch events after my cursor" — same log, same code path. Secrets live in **separate `gm_*` storage and audience-tagged records filtered server-side** by one `visibleTo(record, seat)` chokepoint; nothing is "hidden with v-if". The **GM is a seat** (`role: gm`, `kind: human | ai`), so the v2 AI GM reuses the exact v1 GM command set (`narrate`, `requestRoll`, `rollHidden`, `revealRoll`, `setScene`...) as its tool list and can only produce numbers through server dice.

Recommended approach: a JS monorepo (`apps/desktop`, `apps/server`, `packages/core`) where all business rules (dice parser/evaluator with injected RNG, `can()`, `visibleTo()`, `mergeEvents`, `unreadSummary`, sheet validation and formulas, `decide()`) are pure functions tested with Vitest and shared by client and server; Pinia stores and server handlers are thin shells. STACK recommends **Cloudflare Workers + Durable Objects (SQLite-backed, one object per campaign)**: $0, never sleeps, WebSocket Hibernation, per-room serialized writes for free, and authorization as readable JS code (the direct fix for the author's RLS pain). **The author must know this makes the server JavaScript (not Rust) and ties the backend to Cloudflare's runtime**; Rust learning stays on the Tauri side. Alternatives (PocketBase on a VPS, Convex, a Rust Axum server) are listed below and the decision is still open. The Tauri side stays thin (deep links, single instance, notifications, tray, updater, secure storage).

Key risks: (1) GM secrets leaking to player clients — prevented by the audience model + automated "player payload must not contain X" tests from the first data phase; (2) live and async built as two systems — prevented by the single seq log and a reconnect/catch-up algorithm tested early; (3) free hosting that sleeps or wipes disk — prevented by the backend checklist; (4) unsigned installer vs SmartScreen / Smart App Control / Kaspersky, and an updater key lost or added too late — prevented by a mid-project "friend install rehearsal" with the updater in the very first build; (5) the sheet-template engine exploding in scope — prevented by a data-only schema validated against two real systems before any editor is built, and a thin form-based editor last; (6) async campaigns dying from lost momentum — prevented by "waiting on you" state, a "since you were away" digest and an out-of-app notification channel (the app cannot notify anyone when it is closed).

## Key Findings

### Recommended Stack

Tauri 2.13.x (not the 3.0 alpha) + Vue 3.5 (not 3.6/Vapor RC) + Vite 8 + Vue Router 5 (hash history) + Pinia + SCSS, plain JavaScript everywhere (TypeScript not justified for v1; runtime validation with Zod is the real security boundary; optional `// @ts-check` + JSDoc). Server on Cloudflare Workers + Durable Objects with Hono for routing/CORS, raw `ctx.storage.sql` with a hand-written migrations array (no ORM), Hibernation API WebSockets, DO alarms instead of timers. Distribution via GitHub Releases + `tauri-action` + Tauri updater (NSIS per-user, passive mode, free minisign signature; no paid code signing). Detail: STACK.md.

**Core technologies:**
- **Tauri 2.13 + plugins** (updater, process, notification, deep-link, single-instance, store/keyring, tray): desktop shell — small, official plugins for everything needed, mobile later from same project. Pin >= 2.11.1 (CVE-2026-42184). Rust >= 1.94.
- **Vue 3.5 + Vite 8 + Pinia + Vue Router 5 + sass-embedded**: SPA, author's stack; no SSR.
- **Cloudflare Workers + Durable Objects (SQLite)**: one `CampaignRoom` per campaign + one `Directory` object (players, invites) — $0, never pauses, single-threaded per room (no roll races), same object holds live sockets and async state.
- **Hono 5**: routing + CORS for `http://tauri.localhost` (verify v5 migration notes in the server phase).
- **Zod 4** in `packages/core`: schemas for every command and for sheet templates; doubles as v2 LLM tool schemas.
- **partysocket** (reconnecting WS client), **jose** (device-token JWT via Web Crypto).
- **Own dice engine** in `core/dice` (port grammar from `Work/Utils/scripts/rolar.py`): `NdM`, `+/-`, `kh/kl`, field-driven dice count, Ordem Paranormal zero-attribute case; Web Crypto RNG with rejection sampling on the server, seeded RNG in tests.
- **Vitest 4.1.x repo-wide** (NOT 5.x: `@cloudflare/vitest-pool-workers` 0.23 peers on `^4.1`).

**Version/dependency notes for the author:** Pinia 4.1 declares a `typescript >=5.6` peer (dev-only, not used at runtime) and needs `@vue/devtools-api@^8`; Pinia 3.0.x is the fallback with the same API if adding TS as a dev dep is unwanted. Every dependency still needs the author's approval before install.

**Backend alternatives considered (decision open):**

| Option | Pros | Cons |
|--------|------|------|
| **Cloudflare Workers + Durable Objects** (recommended) | $0, never sleeps, WS hibernation, per-room consistency, auth as testable JS, `core` shared with client, Cloudflare's `agents` SDK fits v2 | Server is JS not Rust; vendor lock-in (mitigated by keeping rules in `core`); TS-first docs; DIY auth (~100 lines) |
| PocketBase 0.40 on a VPS | Built-in auth + admin UI day one | ~US$2-5/month + ops (TLS, backups); API-rules filter expressions = same "policy" debugging style as RLS; single maintainer, repo archived Oct 2026, pre-1.0 |
| Convex (cloud) | Reactive queries, great DX, $0 with hard caps | TS-centric, proprietary data model |
| Rust (Axum + tokio + sqlx SQLite) on a VPS | Max Rust learning | Write auth, fan-out, persistence, ops from scratch while learning Rust; dice/visibility/decide must be ported and kept in sync with the JS `core` (shared test vectors) — doubles the most security-relevant code; scope risk for v1 |
| Rejected | Supabase (author's decision), Firebase (rules language + Blaze card), Render free (sleeps, ephemeral disk), Fly.io free (gone), Oracle Always Free (idle reclaim) | — |

### Expected Features

Table stakes are defined for *this* scope (beginner friends, live + async), not "what Roll20 has". Detail: FEATURES.md.

**Must have (table stakes, v1):**
- Table + invite code/link + durable lightweight identity (display name + device token + recovery path)
- Seats/roles with server-enforced visibility (GM-only notes, NPC GM side, scene dangers, unrevealed clues)
- Typed event feed: narration, IC action/speech, OOC (visually quieter, out of journal), whispers, roll cards, scene changes; rolls immutable, text editable with "edited" mark
- Structured current-scene card (public part + GM part)
- Server dice: free notation incl. `kh/kl` and field-driven count; public / GM-only / blind visibility; reveal as a new event; idempotent (no reroll)
- Template data model (fields, bars, repeating groups, derived values, roll actions, glossary, difficulty scale, creation metadata) + one starter template for the system the group plays + one generic; JSON import/export
- Character sheets from template, bars with quick +/-, click-to-roll resolved server-side from the stored sheet
- Glossary tooltips (hover + tap/focus), plain-language roll card ("Sucesso: precisava de 15")
- Guided creation wizard derived from template + "GM hands a pre-made sheet to a seat"
- No-code template editor (form-based list of sections/fields, never a pixel canvas) — required by PROJECT.md, built last and thin
- Sessions as chapters (open/close, can span days), journal with GM summary + per-player sections
- Clues: private notebook, shared board, GM hand-out, promote private -> shared (copy, original stays private); open threads list
- Async: per-seat read cursor, unread divider + "since you were away" digest, "waiting on" indicator, in-app badges + tray OS toasts + one out-of-app channel
- Light theme per template/campaign + dice animation that only plays back server results

**Should have (differentiators):**
- **GM roll requests with sealed difficulty** (highest value: answers "what do I roll?", drives async "your turn", and is the exact v2 AI API) — recommend pulling into v1
- "Since you were away" digest card (Discord cannot do it)
- Template = system guide (glossary + difficulty scale + `_modelo.md`-aligned rules pages; also v2 AI context)
- v1.x: "before you roll" options, pace setting + nudges, party panel with bars, session-zero lines & veils + anonymous X-card, session-end checklist, visual clue board, simple initiative list, template versioning UI

**Defer (v2+):** AI GM in the GM seat, AI recap/summary drafts, AI-assisted template creation (MCP), mobile client, Obsidian vault import, scene images with pins.

**Anti-features (never in v1):** battle maps/tokens/fog/lighting, scripting/macro language in templates, rules automation, strict turn order outside combat, client-side or deletable/re-rollable dice, built-in voice/video, public discovery/LFG, marketplace/compendium, heavy account system, CRDT co-editing, drag-and-drop sheet canvas, AI features, gamification.

### Architecture Approach

Commands go up over HTTP POST with a `clientCmdId` (idempotency); events come down a per-seat filtered stream (WebSocket), with catch-up via `GET events?after=seq` returning `headSeq`. A pure `decide(state, cmd, actor)` returns events/effects; the handler runs the RNG, assigns `seq` and persists in one transaction (free with a Durable Object; `UPDATE ... last_seq+1 RETURNING` otherwise), then publishes through `visibleTo`. This is a lightweight event log, not full event sourcing: current state (sheets, scene, threads) lives in normal rows updated alongside. Detail: ARCHITECTURE.md.

**Major components:**
1. **packages/core (pure JS)** — dice, sheets (validate, safe expression evaluator, resolveRollAction, upgradeCharacter), `can()` (ignores `kind`), `visibleTo()`, `mergeEvents`, `unreadSummary`, `pendingForSeat`, command schemas, `decide`, `buildGmContext`.
2. **Desktop app** — Vue features (feed, dice, sheets/editor/wizard, journal, clues, scene, invites, gm-screen), thin Pinia stores, `services/api` (commands, stream, catch-up), `services/platform` (tauri.js | browser.js adapter so the SPA also runs in a browser for dev/fallback/mobile).
3. **Rust shell** — deep links + single instance, notifications, tray, updater, secure token storage. No networking or rules in Rust.
4. **Server** — auth (device token), command dispatcher, realtime hub (room per table, per-seat fan-out), crypto RNG adapter, persistence with `gm_*` repos isolated in their own module.
5. **Data model** — `users`, `devices` (hashed token), `tables`, `memberships` (the seat: role, actor_kind, last_read_seq), `invites` (incl. reclaim-seat), `play_sessions` (chapters), `events` (seq, audience, client_cmd_id unique), `rolls` (immutable except `revealed_at`), `roll_requests` (sealed difficulty), `sheet_templates` (versioned JSON), `characters` (`data_json` keyed by field id, removed fields -> `_orphaned`), `scenes` + `gm_scenes`, `entities` + `gm_secrets`, `open_threads`, `journal_entries` (draft/published), `clue_notes`.
6. **(v2) GM agent runner** — LLM tool loop executing the same commands as the AI seat; server-side runner recommended so async and secrecy hold.

Key rules: no gap-based missed-event detection (hidden events consume seq; use `headSeq`); reveal = new `roll.revealed` event, never mutation; no optimistic writes for anything with audience rules; versioned message envelope `{v, type}` so old clients fail clearly after updates; formulas never via `eval`/`new Function` (templates are untrusted input).

### Critical Pitfalls

1. **GM-only data sent to players and hidden by the UI** — audience on every record, single `visibleTo` chokepoint on every outbound path (fan-out, catch-up, reads), `gm_*` tables, automated leak test in CI from the foundation phase.
2. **Forgeable or re-rollable dice** — intent-only API (no result/total/modifier from client), CSPRNG with rejection sampling, unique `(table_id, idempotency_key)`, append-only rolls (voiding is a new visible event), modifiers resolved from the stored sheet.
3. **Live and async as two systems** — one seq log; reconnect = stream `after=lastSeq` + catch-up + merge/dedupe; intent operations instead of whole-object PUTs; read cursor on the server; test with killed server, sleeping laptop, two real machines.
4. **Sleeping/ephemeral free hosting and notifications that assume the app is open** — host must pass the checklist (never sleeps or wakes < 2 s, persistent storage, WebSockets, free limits fit); scheduled backups/export; out-of-app channel sent by the server (Discord webhook digest, debounced via alarm, never GM content); toasts only tested from an installed build (otherwise they come from "PowerShell"); minimize-to-tray as default, no autostart by default.
5. **Unsigned distribution and updater key** — SmartScreen click-through guide in pt-BR with SHA-256, Smart App Control check per friend (SAC blocks unsigned apps with no per-app bypass), VirusTotal + Kaspersky false-positive submission per release, no UPX; updater + pubkey in the first build any friend installs, private key + password backed up outside repo and vaults, CI secret as real env var; fixed bundle identifier/scheme forever; strict CSP, minimal capabilities, no `v-html` on user text, test production origin `http://tauri.localhost` early.
6. **Sheet engine scope (over-built or too rigid)** — data-only schema with fixed block types, a tiny tested declarative evaluator (field refs, arithmetic, min/max/floor, dice terms with field count, `kh/kl`, one conditional for the Ordem Paranormal zero case) — no scripting; prove it with two mechanically different systems as JSON before building the editor.
7. **Beginner-hostile UX and async momentum loss** — unassisted beginner test as a gate in each user-facing phase; notation behind "avançado"; waiting-on, digest, explicit pause state; notification digests, not per-event spam.

v2-specific (architected now): AI runner availability vs async (client runner only acts while host app is open), token cost (async gaps exceed cache TTL; batch turns, summaries not raw log, spend caps), API key storage (OS keyring or encrypted server custody, never webview storage), prompt injection (tools-only numbers and reveals, secret-name leak check on AI narration).

## Implications for Roadmap

Cross-cutting decisions (seats, audience, event log, server dice) go first because retrofitting them is the classic VTT rewrite. Suggested 9 phases for v1:

### Phase 1: Core rules package + walking skeleton
**Rationale:** Pure `core` has no dependencies and is used by everything; the skeleton proves the production path (installed build -> deployed server over WSS with strict CSP) before features pile up.
**Delivers:** `packages/core` with dice parser/evaluator (seeded RNG, ported from `rolar.py`), `can`, `visibleTo`, `mergeEvents` + Vitest; monorepo; Tauri + Vue SPA + platform adapter; deployed server hello; device-token identity + secure storage; CI building the installer; centralized pt-BR strings module.
**Uses:** Tauri 2.13, Vue 3.5, Vite 8, Vitest 4.1, chosen backend.
**Avoids:** Pitfalls 8 (CSP/origin), 18, 22, 24; dev-only success.

### Phase 2: Tables, seats and invites
**Rationale:** No table, nothing to play; the seat model must exist before any permission check.
**Delivers:** create table, memberships with role + actor_kind, invite codes (unambiguous alphabet, expiry, revocation) + https landing page + deep link (with typed-code fallback), reclaim-seat/recovery invite, presence.
**Avoids:** Pitfalls 1 (seat-based roles), 12 (GM as seat), 16, 17.

### Phase 3: Event log, live feed and catch-up
**Rationale:** Backbone of both live and async; test both modes from here on with two real machines.
**Delivers:** command endpoint with idempotency, seq log with audience, per-seat filtered stream, catch-up by `headSeq`, server read cursor, sessions as chapters, typed feed (narration, action, OOC, whisper), automated player-payload leak test, feed pagination.
**Avoids:** Pitfalls 1, 3, 19, 21.

### Phase 4: Server dice, hidden rolls and roll requests
**Rationale:** Core Value; needs audience filtering, now in place.
**Delivers:** free-notation rolls, public/GM-only/blind, reveal event, optional "GM rolled in secret" teaser (table setting), roll void as event, GM roll requests with sealed difficulty, "waiting on you" state, plain-language roll card, dice playback animation.
**Avoids:** Pitfall 2.

### Phase 5: Sheet templates and character sheets
**Rationale:** Largest feature; depends on dice and seats. Schema first, editor last.
**Delivers:** template schema + validation + safe evaluator, proven with Ordem Paranormal + one d20-style system as hand-written JSON; characters (`data_json`, template_version, `_orphaned`); bars with quick +/-; click-to-roll resolved server-side; glossary tooltips; difficulty scale -> outcomes; guided creation wizard + pre-made sheet hand-off; JSON import/export. Could split into 5a (schema + sheets + rolls) and 5b (wizard + tooltips).
**Avoids:** Pitfall 9.

### Phase 6: Template editor (thin, form-based)
**Rationale:** Required by PROJECT.md but only meaningful once the schema is stable; done when it can reproduce the starter templates.
**Delivers:** sections/fields list editor, field types, per-field permissions/flags, glossary and difficulty-scale editing, immutable field ids, removal with confirmation.
**Avoids:** Pitfall 9 (editor before schema), drag-and-drop canvas anti-feature.

### Phase 7: Scene, entities, GM secrets and GM screen
**Rationale:** Makes the GM role real and builds `buildGmContext` (v2 AI context) for free.
**Delivers:** current scene (public + `gm_scenes`), entities (NPC/place/item) with `gm_secrets`, open threads, GM screen fed by `buildGmContext`, reveal to one/all.
**Avoids:** Pitfalls 1, 12.

### Phase 8: Journal, clues and async polish
**Rationale:** Mostly CRUD on established patterns; async features consume data that now exists.
**Delivers:** journal (GM summary + per-player sections, draft/publish, end-session prompt), clue notebook/board with promote-as-copy, "since you were away" digest, tray + OS toasts, out-of-app channel (per decision), campaign export.
**Avoids:** Pitfalls 5, 11, 13 (AI-consumable summaries), 20, 21.

### Phase 9: Distribution, onboarding and visual pass
**Rationale:** Must not be "the final step": the friend install rehearsal should happen as early as phase 3-4 (pull the updater/key setup into the first build friends receive).
**Delivers:** NSIS per-user installer, updater with backed-up key, tested vN -> vN+1 update, pt-BR install guide (SmartScreen, SAC), VirusTotal/Kaspersky routine, beginner onboarding, theme per template/campaign, accessibility/contrast pass.
**Avoids:** Pitfalls 6, 7, 25.

### Phase Ordering Rationale

- Dependency chain from FEATURES/ARCHITECTURE: identity -> table -> seats -> audience-filtered event log -> dice -> template model -> sheets/click-to-roll -> editor; scene/secrets, journal/clues and async polish sit on the log.
- Groups follow `packages/core` + `features/` boundaries (feed, dice, sheets, scene/gm, journal/clues), so each phase is one game concept.
- Distribution risk is front-loaded: walking skeleton is a production build in phase 1, and a real friend install rehearsal + updater happen mid-project, not at the end.
- A beginner "hallway test" and a two-machine test close every user-facing phase from phase 3 on.
- v1 exit criterion (PROJECT.md): one campaign running live and async with real friends. No map/canvas phase before that.

### Research Flags

Needs `/gsd-plan-phase --research-phase`:
- **Phase 1:** backend decision consequences (DO Hibernation in JS, Hono v5 changes, `wrangler`/vitest-pool setup), Tauri production origin/CSP strings, secure token storage choice.
- **Phase 5:** template schema + safe expression evaluator design (two-system spike).
- **Phase 8:** out-of-app notification channel, WebView2 hidden-in-tray WebSocket behavior (unverified, needs a spike), Windows toast identity.
- **Phase 9:** tauri-action tag, updater on public vs private repo, SAC/Kaspersky behavior.
- **v2:** AI runner hosting, cost model with a real vault transcript, key custody.

Standard patterns (skip research): **Phase 2** (invites/seats), **Phase 3** (well-specified in ARCHITECTURE), **Phase 4** (fully specified), **Phase 6** (form over existing schema), **Phase 7** (CRUD on established patterns).

## Open Decisions for the Author

1. **Backend:** Cloudflare Workers + Durable Objects (recommended; JS server, Cloudflare lock-in) vs PocketBase on a VPS vs Convex vs Rust/Axum on a VPS. Blocks phase 1.
2. **Out-of-app notification channel (app closed):** Discord webhook per table (recommended; zero install, server holds the URL, debounced digest) vs email digest vs ntfy/Telegram. Needed before phase 8.
3. **Identity across devices:** reclaim-seat invite issued by the GM + "link another device" code (recommended) vs recovery code shown once vs optional email magic link.
4. **Does the GM see private clue notebooks?** Research suggests private by default with a player "share with GM" toggle (useful as v2 AI context).
5. **Do players see that a hidden roll happened?** Per-table `rollsTeaser` setting ("O mestre rolou algo em segredo") vs nothing. Note: seq gaps already reveal that *something* hidden happened.
6. **Web fallback for friends who cannot install** (Smart App Control on, antivirus block): serve the same SPA on Cloudflare Pages via the browser platform adapter? Cheap insurance; affects phase 1 adapter design and CORS.
7. **Pinia 4 (TS peer dev dependency) vs Pinia 3** (same API, no TS peer).
8. **Client token storage:** `tauri-plugin-store` (STACK: plain JSON, acceptable for friends) vs OS keychain via `keyring` crate (ARCHITECTURE/PITFALLS: recommended, and reused for v2 API keys). Research conflict; recommend keyring.
9. **Pull GM roll requests into v1?** Recommended yes (core of async "your turn" and the v2 AI API).

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | MEDIUM-HIGH | Versions and Cloudflare/Tauri limits verified on official pages and registries on 2026-12-15; "best fit" backend is an opinionated call; Hono v5, partysocket fit and tray WebSocket behavior unverified |
| Features | MEDIUM | Competitor claims from official docs/help centers; table-stakes vs differentiator split is judgment applied to PROJECT.md |
| Architecture | MEDIUM-HIGH | Established patterns cross-checked against Foundry/Roll20 docs; stack-specific details marked "depends on stack" |
| Pitfalls | MEDIUM | Mix of official docs (Tauri, Microsoft, Render, Cloudflare, Oracle) and community reports; AV/SAC behavior needs real-machine tests |

**Overall confidence:** MEDIUM-HIGH

### Gaps to Address

- **Formula language scope conflict:** FEATURES wants a small formula language with a conditional; PITFALLS warns against a "formula engine". Resolution: tiny declarative evaluator with a fixed grammar (refs, arithmetic, min/max/floor, dice with field count, kh/kl, one conditional), no scripting — validate in the phase 5 two-system spike.
- **Token storage conflict** (plugin-store vs keyring): decide in phase 1.
- **WebView2 hidden in tray holding a WebSocket** (background throttling): spike before relying on tray toasts.
- **Exact Tauri 2.13 production origin string** for CORS/CSP: verify in phase 1.
- **Image storage** for portraits/scene images (R2 or similar, size caps): not chosen; decide in phase 2/7.
- **Smart App Control on friends' machines** and Kaspersky behavior: only answerable by the friend install rehearsal.
- **Discord webhook rate limits** (single unofficial source): moot with debounce, verify in phase 8.
- **v2 AI runner and cost:** deferred, but v1 guarantees: commands callable by a non-UI seat, `buildGmContext` tested, secrets only in `gm_*`/`audience=gm`, dice only via commands.

## Sources

### Primary (HIGH confidence)
- Tauri v2 docs: release index, updater, notification, deep linking, capabilities, Windows installer, Windows signing, 2.11.1 release / CVE-2026-42184, CLI 2.10.1 notes
- Cloudflare Durable Objects pricing, limits, WebSocket Hibernation, free-tier changelog, Data Studio; Workers limits
- npm and crates.io registry metadata (versions, peer deps) queried 2026-12-15
- Pinia releases; PocketBase releases; Convex pricing
- Microsoft: Smart App Control FAQ, toast AppUserModelID; Render free tier docs; Oracle Always Free docs
- Bundled Claude API reference (prompt caching, pricing — re-verify at v2)

### Secondary (MEDIUM confidence)
- Foundry VTT docs and modules (roll modes, data models, Custom System Builder, Actually Private Rolls, dice anti-tamper modules)
- Roll20 wiki/help (QuantumRoll, sheets, Charactermancer, safety tools); Owlbear Rodeo blog; Alchemy RPG help; Demiplane changelog; Let's Role; Avrae docs; Storium help; AI Dungeon help (context layers)
- Vue 3.6 RC status, Vite 8, PocketBase move off GitHub, Fly.io/Hetzner pricing (secondary blogs)

### Tertiary (LOW confidence)
- Azure Artifact Signing eligibility for Brazil-based individuals; Discord webhook ~30/min; Tauri backgroundThrottling on WebView2; Kaspersky/NSIS false-positive forum reports; PbP community decay advice; Friends & Fables multiplayer status; Stronghold maintenance status

---
*Research completed: 2026-12-15*
*Ready for roadmap: yes*
