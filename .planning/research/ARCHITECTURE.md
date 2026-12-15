# Architecture Research

**Domain:** Virtual tabletop (VTT) for friends: Tauri desktop client + always-on server, live and asynchronous play, human GM in v1, AI GM (GM's own API key) in v2
**Researched:** 2026-12-15
**Confidence:** MEDIUM overall. The patterns (server-authoritative dice, audience-filtered event log, seat-based roles) come from established VTT and multiplayer practice and are cross-checked against Foundry VTT and Roll20 docs. Specific library and hosting choices belong to STACK.md and are marked "depends on stack" here.

---

## Six decisions that shape everything else

1. **The server is the only authority** for dice, visibility, permissions and ordering. The client sends *intents* ("roll Furtividade for Kauã", "reveal roll #812"), never results. This is the app version of the vault's `dados` mod (no number outside the roller, no rolling twice).
2. **The server filters by audience before sending anything.** Hidden data never reaches a client that may not see it. Hiding it in the UI does not count. This is the app version of `guarda-dos-segredos` and of the vault's "all secrets in one folder" rule.
3. **Each table has one append-only event log with a monotonic sequence number.** Live play, async play and "since you were away" all read the same log: live means "push new events now", async means "fetch events after my cursor".
4. **The GM is a seat, not a person.** Each table membership has a role (`gm` or `player`) and an actor kind (`human`, or `ai` in v2). Every permission check looks at the seat, so in v2 an AI fills the GM seat without new permission code.
5. **Business rules live in a pure JS `core` package**: dice notation, sheet formulas, permission checks (`can`), audience filtering, event merging. Vitest tests it with no Vue and no network. Pinia stores and server handlers are thin shells over it. If the backend runs JS (see STACK.md), the same package runs on both sides.
6. **The Tauri (Rust) side stays thin.** It handles OS integration only: keychain, deep links, single instance, notifications, updater. Networking and game logic stay in the web layer, so the Vue SPA can move to mobile and run in a plain browser during development.

---

## Standard Architecture

### System Overview

```
┌──────────────────────────────────────────────────────────────────────┐
│                     DESKTOP CLIENT (Tauri v2)                        │
├──────────────────────────────────────────────────────────────────────┤
│  Vue 3 SPA (WebView2)                                                │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────┐  │
│  │ Feed /   │ │ Dice UI  │ │ Sheets + │ │ Journal  │ │ GM screen │  │
│  │ Scene    │ │ (cards)  │ │ editor   │ │ + Clues  │ │ (gm only) │  │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘ └─────┬─────┘  │
│       └────────────┴──── Pinia stores (thin) ─┴─────────────┘        │
│                              │ calls                                 │
│  ┌───────────────────────────┴──────────────────────────────────┐    │
│  │ packages/core (pure JS): dice, sheets, can(), audience,      │    │
│  │ mergeEvents, unreadSummary, validate*()                       │    │
│  └──────────────────────────────────────────────────────────────┘    │
│  ┌────────────────────────┐   ┌──────────────────────────────────┐   │
│  │ api client             │   │ platform adapter                 │   │
│  │ HTTP commands + event  │   │ secureStore / deepLink / notify  │   │
│  │ stream (WS or SSE)     │   │ (Tauri impl | browser impl)      │   │
│  └───────────┬────────────┘   └───────────────┬──────────────────┘   │
│              │                    Rust: keyring cmd, deep-link,      │
│              │                    single-instance, notification,     │
│              │                    updater                            │
└──────────────┼───────────────────────────────────────────────────────┘
               │ HTTPS (commands, catch-up)  +  WSS/SSE (live events)
┌──────────────┼───────────────────────────────────────────────────────┐
│              ▼              SERVER (always on)                       │
├──────────────────────────────────────────────────────────────────────┤
│  ┌────────────┐  ┌─────────────────┐  ┌───────────────────────────┐  │
│  │ Auth       │  │ Command handler │  │ Realtime hub              │  │
│  │ (device    │─▶│ validate→decide │─▶│ room per table, fan-out   │  │
│  │  token)    │  │ →persist→publish│  │ filtered by audience      │  │
│  └────────────┘  └───────┬─────────┘  └───────────────────────────┘  │
│                          │ uses                                      │
│  ┌───────────────────────┴──────────────────────────────────────┐    │
│  │ packages/core (same code)  +  RNG adapter (CSPRNG)           │    │
│  └──────────────────────────────────────────────────────────────┘    │
│  ┌──────────────────┐  ┌──────────────────────────────────────────┐  │
│  │ GM context       │  │ (v2) GM agent runner: LLM tool loop that │  │
│  │ builder          │◀─│ calls the SAME commands as a human GM    │  │
│  └──────────────────┘  └──────────────────────────────────────────┘  │
├──────────────────────────────────────────────────────────────────────┤
│                          PERSISTENCE                                 │
│  ┌──────────┐ ┌───────────┐ ┌──────────┐ ┌───────────┐ ┌──────────┐  │
│  │ identity │ │ tables /  │ │ events   │ │ sheets /  │ │ gm_*     │  │
│  │ devices  │ │ members / │ │ (log,    │ │ characters│ │ (secrets,│  │
│  │          │ │ invites   │ │ seq)     │ │ journal / │ │ scene gm │  │
│  │          │ │           │ │ cursors  │ │ clues     │ │ side)    │  │
│  └──────────┘ └───────────┘ └──────────┘ └───────────┘ └──────────┘  │
└──────────────────────────────────────────────────────────────────────┘
```

**Direction of data flow:** commands go up (client → server, HTTP). Events come down (server → client, socket stream or catch-up fetch). Clients never talk to each other, and there is no peer-to-peer mode.

### Component Responsibilities

| Component | Owns | Talks to | Typical implementation |
|-----------|------|----------|------------------------|
| **Vue views/features** | Rendering, input, accessibility, pt-BR text | Pinia stores only | `<script setup>` SFCs, SCSS tokens |
| **Pinia stores** | Reactive client state (events list, cursor, my seat, open sheet) | core (pure calls), api client | `defineStore` setup style, no business rules inside |
| **packages/core** | All rules: dice parse/evaluate, sheet schema validation and formulas, `can(actor, action, resource)`, `visibleTo(event, seat)`, `mergeEvents`, `unreadSummary`, `decide(state, command, actor)` | Nothing (pure). Randomness is injected | Plain ES modules + Vitest |
| **api client** | Sending commands with an idempotency key, the event subscription, catch-up paging, reconnect with `after=seq` | Server, platform adapter (token) | `fetch` + `WebSocket`/`EventSource` inside the webview |
| **platform adapter** | `secureStore.get/set`, `onDeepLink`, `notify`, `openExternal` | Tauri plugins/commands, or browser fallbacks | One interface, two implementations (`tauri.js`, `browser.js`) |
| **Rust shell** | Keychain access (the token, later the AI key), deep-link registration, single instance, OS notifications, auto-update | OS | Tauri v2 plugins + 1-2 tiny `#[tauri::command]`s using the `keyring` crate |
| **Auth** | Device token → user, user → table seats | Persistence | Bearer token checked on HTTP and on socket connect |
| **Command handler** | Load state, call `core.decide`, run side effects (RNG), assign the next `seq` in one transaction, publish | core, RNG adapter, persistence, realtime hub | One handler per command type, or one generic dispatcher |
| **Realtime hub** | Room per table, presence, fan-out of new events filtered per connected seat | Command handler (receives new events), clients | Depends on stack: Durable Object per table, Node/Bun WS server with rooms, or SSE |
| **RNG adapter** | Cryptographically secure, unbiased integers | Command handler | `crypto.getRandomValues` + rejection sampling. Tests swap in a seeded RNG |
| **GM context builder** | Assembling "everything the GM needs right now" from public plus `gm_*` data | Persistence | Pure function over loaded rows. Feeds the GM screen in v1 and the AI prompt in v2 |
| **GM agent runner (v2)** | LLM tool-use loop acting as the GM seat | Context builder, the same command API, Anthropic API | Server worker (recommended) or the GM's client (see the AI section) |

---

## What is server-authoritative

| Concern | Authority | Client's role | Why |
|---------|-----------|---------------|-----|
| Dice results | **Server** (CSPRNG) | Sends the intent: notation, or `characterId + rollActionId` | Foundry rolls on the client (Mersenne Twister), and the community ships both "fudge" and "anti-tamper" modules for that reason. Roll20's QuantumRoll rolls only on its servers and signs the results. We follow Roll20 |
| Roll modifiers from a sheet | **Server** resolves the formula from the stored sheet | Shows a preview using the same core function | Otherwise a client could send "+20" |
| Visibility of any record | **Server** filters by audience on every read and every push | Renders what arrives | Foundry's core GM/blind rolls "only half-hide": players may still see placeholders, and 3D dice animate for everyone. Filtering at the source avoids this whole class of leak |
| Permissions (who edits what) | **Server** via `core.can()` | Uses the same `can()` to hide buttons (UX only) | One function, two uses, no drift |
| Ordering / `seq` | **Server**, per-table monotonic | Sorts and dedupes by `seq` | Catch-up and live merge rely on it |
| Read cursor ("seen up to") | **Server** stores it per member | Advances it after rendering | Works across devices, and the server needs it for "waiting on you" |
| Presence / typing | Server, kept in memory only | Heartbeat | Not worth persisting |
| Draft text, UI state | Client | — | Local only |

---

## Data Model

Written as a generic relational model (fits SQLite/D1, Postgres or a document store with small changes). JSON columns hold the system-specific parts. **Secret material lives in separate `gm_*` tables, not in a field inside a public row.** A careless serializer or `SELECT *` on a public table cannot leak what is not there. This is the vault's "Segredos/ folder" rule turned into schema.

### Identity and membership

| Entity | Key fields | Notes |
|--------|-----------|-------|
| `users` | `id`, `display_name`, `avatar`, `created_at` | No email or password in v1 |
| `devices` | `id`, `user_id`, `token_hash`, `label`, `last_seen_at`, `revoked_at` | The raw token exists only on the device (OS keychain). The server stores a hash |
| `tables` (campaigns) | `id`, `name`, `system_template_id`, `settings_json` (e.g. difficulty open or secret, rolls teaser on/off), `last_seq`, `created_by` | One "table" = one campaign. `last_seq` is the counter for events |
| `memberships` | `table_id`, `user_id` (null for the AI seat), `role` (`gm`/`player`), `actor_kind` (`human`/`ai`), `character_id?`, `last_read_seq`, `joined_at` | **The seat.** Permissions read this row, never a global "is GM" flag on the user |
| `invites` | `code` (6-8 chars, unambiguous alphabet), `table_id`, `role`, `max_uses`, `uses`, `expires_at`, `reclaim_membership_id?` | `reclaim_membership_id` lets the GM issue a link that rebinds an existing seat to a new device (account recovery without email) |

### Play: sessions, events, rolls

| Entity | Key fields | Notes |
|--------|-----------|-------|
| `play_sessions` | `id`, `table_id`, `number`, `title`, `status` (`open`/`closed`), `opened_at`, `closed_at` | A **chapter**, not a connection window. Vault sessions run over several days (session 8 ran from 11-21 to 11-27), so live and async events belong to the same open session |
| `events` (feed log) | `table_id`, `seq`, `id`, `session_id`, `type`, `actor_membership_id`, `audience`, `payload_json`, `created_at`, `client_cmd_id` | Append-only. Unique `(table_id, seq)` and unique `(table_id, client_cmd_id)` (idempotency) |
| `rolls` | `id`, `table_id`, `event_seq`, `roller_membership_id`, `notation`, `source_json` (sheet action or free), `dice_json` (each die), `total`, `audience`, `revealed_at`, `request_id?` | Immutable after insert apart from `revealed_at`. The event carries a copy of the result for rendering |
| `roll_requests` | `id`, `table_id`, `target_membership_id`, `check_json` (skill/attribute), `sealed_difficulty`, `difficulty_visibility` (`open`/`secret`), `status`, `roll_id?` | GM asks for a check, and the difficulty is **locked in before the die** (the vault records the DC before the roll). The player clicks, and the server rolls and compares. Drives "waiting on you" in async play |
| `presence` | in memory only | — |

**Event `type` vocabulary (v1):** `narration`, `speech` (in character), `action`, `ooc`, `roll`, `roll.request`, `roll.revealed`, `scene.changed`, `clue.shared`, `journal.published`, `member.joined`, `session.opened/closed`, `system`.

**`audience` values:** `table` (everyone), `gm` (GM seat(s) only), `members:[ids]` (whisper / a specific player plus the GM), `self` (only the actor, for self rolls). The GM always sees `members:*`. `self` is the only audience even the GM does not see; keep it, it is how a player's private notebook entries can also show up in their own feed.

### Hidden and revealable rolls

- **GM hidden roll:** stored with `audience=gm`. Players receive nothing. Optional per-table setting `rollsTeaser`: also emit a `table` event "the GM rolled something in secret", with no numbers. Foundry players often see this as a placeholder by accident; here it is an explicit choice that adds tension.
- **Blind roll (the player rolls without seeing the result, e.g. a Perception check):** the actor is the player, `audience=gm`. Same mechanism.
- **Reveal:** never mutate the old event's audience in place. Append a new `roll.revealed` event with `audience=table` whose payload carries the full roll, and set `rolls.revealed_at`. Clients that never received the hidden event still get everything they need, and the log stays append-only, so catch-up stays correct.

### Characters and per-system sheet templates

| Entity | Key fields | Notes |
|--------|-----------|-------|
| `sheet_templates` | `id`, `system_key`, `version`, `name`, `schema_json`, `glossary_json`, `created_by`, `published_at` | Versioned. Editing creates a new version. In-app editor (v1), AI-assisted (v2) |
| `characters` | `id`, `table_id`, `owner_membership_id`, `template_id`, `template_version`, `data_json`, `portrait`, `updated_at` | `data_json` is keyed by field id from the template. The server validates it with `core.validateCharacter(template, data)` |
| `gm_character_notes` | `character_id`, `notes_json` | GM-only side of a PC (e.g. a secret mark), kept apart from the sheet |

Template schema shape (illustration, not final):

```json
{
  "system": "ordem-paranormal", "version": 3, "name": "Ordem Paranormal",
  "glossary": { "DT": "Dificuldade do teste: o número que o dado precisa alcançar.",
                "Sanidade": "..." },
  "sections": [
    { "id": "attributes", "kind": "attributes",
      "fields": [ { "id": "agi", "label": "Agilidade", "type": "number", "min": 0, "max": 5 } ] },
    { "id": "bars", "kind": "resources",
      "fields": [ { "id": "pv", "label": "Vida", "type": "bar", "max": "=12 + vig * 3" } ] },
    { "id": "skills", "kind": "skills",
      "fields": [ { "id": "furtividade", "label": "Furtividade", "attr": "agi", "type": "rank",
                    "ranks": { "destreinado": 0, "treinado": 5, "veterano": 10 } } ] },
    { "id": "inventory", "kind": "list",
      "itemFields": [ { "id": "name", "type": "text" }, { "id": "weight", "type": "number" } ] }
  ],
  "rollActions": [
    { "id": "skill-test", "for": "skills", "label": "Teste de {label}",
      "formula": "{attr}d20kh1 + {rank}", "zeroAttr": "2d20kl1 + {rank}" }
  ],
  "creationSteps": [ { "section": "attributes", "help": "Distribua 4 pontos..." } ]
}
```

- **Formulas run through a small safe expression evaluator in `core`, never `eval()` or `new Function()`.** Templates are user-authored content shared between friends. In v2 an AI writes them, so treat them as untrusted input.
- `rollActions` let a player click "Furtividade" without knowing notation. The client sends `{ characterId, actionId, fieldId }`, and the server builds the notation from the *stored* sheet.
- `glossary` feeds the hover explanations ("DT", "Sanidade") and also goes into the AI GM's context in v2.
- `creationSteps` drives guided character creation for beginners.
- **Template version upgrades:** additive changes (new field with a default) apply automatically. Removed fields move to `data_json._orphaned` instead of being deleted. Keep it at that; do not build a migration DSL.

### Scene, journal, clues, GM secrets

| Entity | Key fields | Audience |
|--------|-----------|----------|
| `scenes` | `id`, `table_id`, `is_current`, `where`, `when`, `who_json`, `public_dangers`, `image` | table. The vault's "Cena atual" |
| `gm_scenes` | `scene_id`, `hidden_json` (enemies, what comes next, sealed difficulties) | gm. The vault's `Segredos/<campanha>/Cena.md` |
| `gm_secrets` | `id`, `table_id`, `scope` (`campaign`/`entity`/`thread`), `entity_ref?`, `title`, `body_md`, `discovered_at?` | gm. Campaign truths, an NPC's hidden side, planned clues |
| `entities` | `id`, `table_id`, `kind` (`npc`/`place`/`item`/`faction`), `name`, `public_md`, `status`, `attitude` | table. Each has an optional `gm_secrets` row with `scope=entity` |
| `open_threads` | `id`, `table_id`, `title`, `status`, `public_md` | table ("Linhas abertas") |
| `journal_entries` | `id`, `session_id`, `author_membership_id`, `kind` (`gm_summary`/`player_summary`), `body_md`, `status` (`draft`/`published`) | Draft: author only. Published: table |
| `clue_notes` | `id`, `table_id`, `owner_membership_id`, `scope` (`private`/`shared`), `body_md`, `links_json` (event seqs, entities), `shared_with_gm` | private → owner only (+GM if `shared_with_gm`). shared → table |

Notes:
- A **private clue notebook is private from the GM by default**, with an explicit "share with the GM" toggle. The vault tracks "what the player suspects and plans" (`O que quem joga suspeita e planeja`), and an AI GM in v2 benefits from that. Making it opt-in respects players and gives v2 that context. This is a product decision to confirm with the author.
- "Promote to shared board" copies a private note into a new `shared` note and emits a `clue.shared` event, so the group sees it in the feed.
- The GM summary is one row per session. Player summaries are one row per player per session. All are drafts until published.

---

## Realtime transport, async persistence, catch-up

### Recommended contract (backend-agnostic)

- **Commands go up over HTTP POST** (`POST /tables/:id/commands` with `{type, clientCmdId, payload}`). This gives a clear response or error per action, natural retries, idempotency through `clientCmdId`, and easy testing. Under 1 s of latency is irrelevant for a narrative feed.
- **Events come down a stream** filtered per seat. A WebSocket is the default; SSE works just as well because the stream is one-way. The choice of stream type then follows the backend: Durable Objects and Node/Bun servers fit WebSockets, PocketBase fits SSE. The client code changes only inside `api client`.
- **Catch-up:** `GET /tables/:id/events?after=<seq>&limit=200` returns filtered events plus `headSeq`.

### Connect/reconnect algorithm (race-free)

```
1. open stream with after=lastSeq; buffer incoming events
2. GET events?after=lastSeq (page until headSeq)
3. core.mergeEvents(local, fetched ∪ buffered)  → dedupe by seq, sort
4. render; then POST read cursor = highest seq actually shown
```

**Do not detect "missed events" by looking for gaps in `seq`.** Hidden events (`audience=gm`) use up sequence numbers too, so a player always sees gaps. Use `headSeq` from the server instead. Side effect worth knowing: a player can tell that *something* hidden happened from the gaps. For friends that is acceptable, and the optional teaser makes it a feature. If it ever matters, give each audience its own counter (a v2+ concern).

### "Since you were away"

Everything comes from the log and `memberships.last_read_seq`, through a pure `core.unreadSummary(events, lastReadSeq, mySeat)`:
- counts by type (3 narrations, 2 rolls, 1 clue shared),
- **things addressed to me**: an open `roll_request` targeting my seat, mentions of my character, whispers,
- a "Você foi chamado para rolar Percepção" call to action at the top.

"Waiting on you" is real state (`roll_requests.status = pending`), not just a guess from unread counts. That is what makes async play workable for beginners.

### Notifications

| When | How | Confidence |
|------|-----|-----------|
| App open or in the tray | OS notification through the Tauri notification plugin, triggered by an event for my seat | MEDIUM |
| App closed | **Nothing reaches a desktop app that is not running.** Options: (a) optional Discord webhook per table (friends already live in Discord/WhatsApp), (b) email later. Flag as a gap; see PITFALLS | MEDIUM |

Recommend making "minimize to tray instead of quit" the default, so async notifications actually arrive.

### Concurrency on the server

Each table needs **serialized writes** so `seq` has no duplicates and `decide()` always sees current state.
- Durable Object per table: single-threaded per room, so this comes for free (depends on stack).
- Node/Bun + SQL: inside one transaction, `UPDATE tables SET last_seq = last_seq + 1 WHERE id=? RETURNING last_seq`, then insert the event. This row lock serializes writes per table.
- At 2-7 users per table, contention is effectively zero. Correctness is the only reason for this.

---

## Role model and the AI GM (designed in v1, built in v2)

### Actor and permission check

```js
// packages/core/permissions/can.js — pure, used by server (enforce) and client (hide buttons)
export function can(actor, action, resource) {
  // actor = { membershipId, role: 'gm'|'player', kind: 'human'|'ai' }
  switch (action) {
    case 'feed.narrate':      return actor.role === 'gm'
    case 'roll.hidden':       return actor.role === 'gm'
    case 'roll.reveal':       return actor.role === 'gm' || resource.rollerId === actor.membershipId
    case 'character.edit':    return actor.role === 'gm' || resource.ownerId === actor.membershipId
    case 'gmSecret.read':     return actor.role === 'gm'
    case 'clue.read':         return resource.scope === 'shared'
                                  || resource.ownerId === actor.membershipId
                                  || (actor.role === 'gm' && resource.sharedWithGm)
    default:                  return false   // deny by default
  }
}
```

`kind` does not appear in permission rules. That is deliberate: an AI GM has exactly the powers of a human GM, no more. Separate guardrails (rate, cost) apply to `kind: 'ai'` at the runner level, not in `can()`.

### The command vocabulary is the AI GM's toolset

Design the v1 GM commands as small, well-named, schema-validated intents: `narrate`, `requestRoll` (with sealed difficulty), `rollHidden`, `revealRoll`, `setScene`, `updateEntity`, `addSecret`, `markSecretDiscovered`, `publishJournal`, `whisper`. In v2 these map 1:1 onto LLM tool definitions (JSON schema already exists from validation). The decisive property: **the AI can only produce numbers by calling `rollHidden`/`requestRoll`, which the server executes.** That enforces the `dados` mod by architecture, not by a hook that checks the AI's output afterwards.

### GM context builder (build it in v1 for the human GM screen)

`buildGmContext(tableId)` assembles, in layers ordered from stable to volatile:

| Layer | Contents | Changes | LLM cache fit (v2) |
|-------|----------|---------|-------------------|
| 1. Rules | GM craft guide, system summary + glossary, table house rules | Rarely | Stable prefix, 1-hour cache TTL |
| 2. Campaign | Premise, tone, `gm_secrets` (campaign scope), entity list with secret sides | Per session | Stable prefix |
| 3. Session | Session diary so far, open threads, characters' current sheets (bars) | Per scene | Second cache breakpoint |
| 4. Now | Current scene + `gm_scenes`, last N events, pending roll requests | Every turn | Not cached (tail) |

In v1 this same function feeds the GM screen ("lado do mestre": scene secrets, NPC hidden sides, sealed difficulties). So it gets built and tested before any AI exists.

Prompt caching facts that shape v2 (from the Claude API reference): the cache matches on prefix order `tools → system → messages`. The default TTL is 5 minutes, with an optional 1-hour TTL. Mid-conversation system messages can inject operator context without breaking the cached prefix. **Async play has gaps of hours between turns, longer than any cache TTL**, so in async mode every AI turn pays full input price for the prefix. That argues for (a) keeping layers 1-3 compact (summaries, not the raw log: the vault already does this with Agora blocks and a core secrets file split from the rest), and (b) **batching**: the AI GM responds once to all player actions since its last turn, not once per message.

### Where the AI call runs: two options

| | A. GM's client runs the agent | B. Server worker runs the agent (recommended for v2) |
|---|---|---|
| Key storage | OS keychain on the GM's machine (Rust `keyring` command). Never leaves the machine | Encrypted at rest on the server (server-held key). GM can revoke anytime |
| Async play | AI acts **only while the host's app is open** (tray helps but is fragile) | AI acts whenever players post, 24/7 |
| Secrecy | Host's client receives all GM-only context. If the host also plays (common in solo or AI-GM tables), they can peek through devtools | GM context never leaves the server. No player client ever holds secrets |
| Server cost | None | A queue + long-running job (LLM calls take tens of seconds; needs a host that allows that, depends on stack) |
| Network | Direct HTTPS to Anthropic. CORS works with `anthropic-dangerous-direct-browser-access: true`, or call from Rust and skip CORS entirely | Server → Anthropic |
| Trust | Author holds nothing | Author's server holds friends' keys. Mitigate: recommend a dedicated key in a separate Anthropic workspace with a spend limit |

**Recommendation:** B for v2, because the core value includes async play and secrets, and A breaks both. v1 does not decide this; it guarantees that either runner can be added:
1. Commands can be called by a non-UI actor (the auth layer accepts a server-issued seat token for an `ai` membership).
2. `buildGmContext` exists and is tested.
3. GM-only data lives only in `gm_*` tables / `audience=gm`.
4. Dice are only produced by commands.

If the chosen host cannot run jobs that last minutes, fall back to A with a clear "the AI GM plays while the host's app is open" notice.

---

## Invites and lightweight identity

**Flow (no passwords, no email in v1):**

```
First launch
  → "Como quer ser chamado?"  (display name)
  → POST /auth/device  → server creates user + device, returns raw token once
  → platform.secureStore.set('device_token', token)   (OS keychain via Rust)

GM creates table → POST /tables/:id/invites → code "K7QM-2P"
  → shares link https://<site>/j/K7QM-2P  (or just the code)
     the page tries rpgproject://join/K7QM-2P, and shows the code + download link as fallback

Friend opens link → Tauri deep link → app receives URL (onOpenUrl / getCurrent)
  → validate format → POST /invites/K7QM-2P/accept → membership created → open table
```

- **Deep links on Windows:** the URL arrives as a command-line argument to a new process. Use the single-instance plugin with its `deep-link` feature so the running app receives it. Schemes are registered at install time from `tauri.conf.json`; `register_all()` covers dev mode. Anyone can spoof a deep link through command-line args, so treat the URL as untrusted and validate it (official Tauri docs).
- **Always accept a typed code too.** A deep link may fail (unsigned installer, antivirus, user on another machine), and typing "K7QM-2P" always works.
- **Recovery:** the GM generates a "reclaim seat" invite bound to an existing membership. Optionally, a signed-in device can generate a "link another device" code. Either covers a lost or new PC without email.
- **Token on the socket:** send it in the first message or a header, never in the URL query string (query strings end up in logs).
- **Secrets on the client:** OS keychain through the Rust `keyring` crate behind one Tauri command. Do not use `tauri-plugin-store` (plain JSON file) or `localStorage`. The official Stronghold plugin page shows no deprecation notice, but community sources say it is slated for removal. Avoid it either way: it is heavier than needed (MEDIUM confidence).

**Depends on stack:** if the chosen backend has built-in auth (e.g. PocketBase users), the device-token model can sit on top of it as "anonymous user + generated credential". Keep the invite/seat/reclaim logic in our own tables either way.

---

## Recommended Project Structure

One repo with workspaces, so the server and the client import the same `core`.

```
rpgproject/
├── packages/
│   └── core/                    # PURE JS. No Vue, no fetch, no Date.now()/Math.random() inside rules
│       ├── dice/                # parse.js (notation grammar), evaluate.js (rng injected), format.js
│       ├── sheets/              # validateTemplate.js, validateCharacter.js, expr.js (safe evaluator),
│       │                        # resolveRollAction.js, derived.js, upgradeCharacter.js
│       ├── permissions/         # can.js, actor.js
│       ├── visibility/          # visibleTo.js (event × seat), filterEvents.js
│       ├── feed/                # mergeEvents.js, unreadSummary.js, pendingForSeat.js
│       ├── commands/            # schemas.js (shared validation), decide.js (state, cmd, actor → events | error)
│       ├── gm/                  # buildGmContext.js (layers), works on plain loaded data
│       └── __tests__/           # Vitest; seeded RNG for dice
├── apps/
│   ├── desktop/
│   │   ├── src-tauri/           # Rust: main.rs, keyring command, plugins (deep-link, single-instance,
│   │   │                        # notification, updater), tauri.conf.json (CSP connect-src = server)
│   │   └── src/                 # Vue SPA
│   │       ├── main.js, App.vue, router/
│   │       ├── services/
│   │       │   ├── api/         # http.js (commands + idempotency), stream.js (WS/SSE + reconnect), catchup.js
│   │       │   └── platform/    # index.js picks tauri.js | browser.js (secureStore, deepLink, notify)
│   │       ├── stores/          # thin Pinia shells: session.js (me/token), table.js, feed.js,
│   │       │                    # sheets.js, journal.js, clues.js, gm.js
│   │       ├── features/        # feed/, dice/, sheets/ (viewer, editor, creation wizard), journal/,
│   │       │                    # clues/, scene/, invites/, gm-screen/  (components + composables)
│   │       ├── components/      # generic UI (Tooltip with glossary, Bar, Card, Modal)
│   │       └── styles/          # tokens.scss, base, themes
│   └── server/
│       ├── http/                # routes: auth, invites, commands, events (catch-up), templates
│       ├── realtime/            # hub: rooms per table, per-seat filtered fan-out, presence
│       ├── handlers/            # command dispatcher: load → core.decide → rng side effects → tx persist → publish
│       ├── rng/                 # crypto RNG adapter
│       ├── persistence/         # repositories; migrations; gm_* repos kept in their own module
│       └── ai/                  # (v2) runner, tool mapping from commands/schemas.js, key vault
└── docs/
```

### Structure Rationale

- **packages/core** is the heart and the most testable part. The author's rule ("business rules in a pure function tested with Vitest, store is a thin shell") goes beyond style here: the same `can()`, `visibleTo()` and `resolveRollAction()` have to agree on client and server, and sharing one module is how that is guaranteed.
- **Randomness is injected** (`evaluate(parsed, rng)`). Production passes the crypto RNG, tests pass a seeded one. This keeps dice code pure and deterministic under test.
- **gm_* repositories live in their own module** so a code review can grep for every place secrets are read.
- **features/** groups by game concept, matching how the roadmap will phase work (feed, dice, sheets, journal, clues).
- **services/platform** isolates Tauri. The SPA runs in a normal browser with `browser.js` during development (fast HMR, Vue devtools), and the same abstraction is the seam for mobile later.
- **Port the notation grammar from the existing util** `Work/Utils/scripts/rolar.py` (`3d20h+5`, `2d6+3`, shows each die) into `core/dice/parse.js`, so app notation and vault notation stay identical.

**Depends on stack:** if the backend is not JS (e.g. Rust or Go), `core` still exists for the client (previews, `can()` for UI). Dice, visibility and `decide` then need a server-side port with shared test vectors (JSON fixtures both test suites run). That doubles the most security-relevant code, so it is a strong argument for a JS/TS server runtime. Rust practice can come from the Tauri shell.

---

## Architectural Patterns

### Pattern 1: Command → decide → events (lightweight event log, not full event sourcing)

**What:** Clients send intents. A pure `decide(state, command, actor)` returns either an error or a list of new events plus state-row updates. The handler persists both in one transaction and publishes the events.
**When to use:** Every write that players or the GM can see.
**Trade-offs:** You get a perfect feed history, idempotency, async catch-up and an AI toolset for free. This is **not** full event sourcing: current state (sheets, scene, threads) is stored as normal rows updated alongside the event, so there are no replays or projections to rebuild. Full event sourcing is overkill at this size.

```js
// packages/core/commands/decide.js
export function decide(state, cmd, actor) {
  if (!can(actor, cmd.type, cmd.resource ?? {})) return { error: 'forbidden' }
  switch (cmd.type) {
    case 'roll.fromSheet': {
      const notation = resolveRollAction(state.template, state.character, cmd.payload)
      // the handler executes the side effect (RNG) and fills `result`
      return { effects: [{ kind: 'roll', notation, audience: 'table' }] }
    }
    case 'roll.reveal':
      return { events: [{ type: 'roll.revealed', audience: 'table',
                          payload: { rollId: cmd.payload.rollId } }] }
    // ...
  }
}
```

### Pattern 2: Audience-tagged records + filter at the edge

**What:** Every event and every readable record has an `audience`. One function, `visibleTo(record, seat)`, is applied on **every** outbound path: socket fan-out, catch-up endpoint, entity reads.
**When to use:** Always. This is the main security property of the app.
**Trade-offs:** You must remember every outbound path. Mitigate with a single `send(seat, records)` chokepoint in the server and a test suite of "player must never receive X" fixtures.

### Pattern 3: Thin Pinia store over pure core

```js
// apps/desktop/src/stores/feed.js
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { mergeEvents, unreadSummary } from '@rpg/core/feed'
import { useSessionStore } from './session'

export const useFeedStore = defineStore('feed', () => {
  const events = ref([])
  const headSeq = ref(0)
  const lastReadSeq = ref(0)
  const session = useSessionStore()

  function ingest(incoming, head) {            // called by api/stream + api/catchup
    events.value = mergeEvents(events.value, incoming)
    headSeq.value = Math.max(headSeq.value, head ?? 0)
  }
  const unread = computed(() => unreadSummary(events.value, lastReadSeq.value, session.seat))

  return { events, headSeq, lastReadSeq, ingest, unread }
})
```

The store holds state and delegates. `mergeEvents` and `unreadSummary` have Vitest tests with no Vue involved.

### Pattern 4: Sealed difficulty before the die

**What:** `roll_requests.sealed_difficulty` is written when the GM asks for the check. The server compares it after rolling. Whether players see it depends on the table setting (open vs secret difficulty, as in the vault's Sala Escura rules: open outside combat, secret in combat).
**Why:** It removes the temptation (human or AI) to pick the difficulty after seeing the roll. The vault's `dados` mod warns when the difficulty was not recorded; here it is impossible to skip.

---

## Data Flow

### Key flows

**1. Player rolls from the sheet (live or async)**
```
Click "Furtividade" → stores/sheets.rollAction() → api POST command {roll.fromSheet, clientCmdId}
  → server: auth → load character+template → core.decide → rng → tx{ seq++, insert roll+event }
  → hub: for each connected seat, visibleTo? → push event
  → every client: feed.ingest → dice card renders (with each die, as in the vault)
Async: offline players get it on next connect via catch-up; unreadSummary highlights it
```

**2. GM hidden roll, later revealed**
```
GM: rollHidden → event(audience=gm) [+ optional teaser event(audience=table)]
… later … GM: revealRoll(rollId) → new event roll.revealed(audience=table, full payload)
Players: never received the hidden event; the reveal is self-contained
```

**3. Roll request (the async backbone)**
```
GM: requestRoll{target: Kauã, check: Percepção, sealedDifficulty: 15, visibility: secret}
  → event roll.request (table sees "Mestre pediu Percepção para Kauã", no number)
  → Kauã's seat: pendingForSeat → banner + OS notification
Kauã clicks → server rolls, compares with sealed 15 → roll event (success/fail shown; number per setting)
  → request status = resolved → GM sees it next time they open the app
```

**4. Catch-up after days away**: see the connect/reconnect algorithm above. The cursor is advanced only for what was actually rendered.

**5. Invite**: see the invites section.

**6. (v2) AI GM turn, server runner**
```
Trigger: new player events since AI's last turn (debounced, e.g. 2-5 min in async; immediate in live)
  → buildGmContext(table) (layers 1-3 cached prefix, layer 4 tail)
  → LLM tool loop; each tool_use = a normal command executed as the AI seat (same decide/can/rng)
  → events published to players exactly like a human GM's
```

### State management summary

```
Server DB (truth) ──events──▶ api client ──ingest──▶ Pinia (thin) ──computed via core──▶ Vue views
Vue views ──intent──▶ Pinia action ──▶ api client ──POST command──▶ server
```

No optimistic writes for dice or anything with audience rules. A narration or chat message may render as "sending…" until its event arrives with a `seq`.

---

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|--------------------------|
| 1-5 tables, 2-7 users each (actual target) | Single server process or one Durable Object per table, one small DB. Nothing to optimize |
| ~100 tables | Paginate the feed (load the last ~200 events, lazy-load older ones). Add an index on `(table_id, seq)`. Still a monolith |
| Beyond | Not a goal. The architecture would survive by sharding per table (tables are fully isolated), which the per-table room design already allows |

### Scaling priorities (what actually breaks first)

1. **Free-tier hosts that sleep or cap connections.** A host that sleeps kills live sockets and adds cold starts to async catch-up. This is a stack decision (see STACK.md / PITFALLS.md), not a code one. The reconnect + catch-up algorithm makes the client tolerate it.
2. **Feed and context growth in long campaigns.** The vault's sessions pass 100k tokens. In the UI, use pagination. For v2 AI cost, use summaries per session (the published GM journal *is* that summary) and keep the raw log out of the prompt.

---

## Anti-Patterns

### Anti-Pattern 1: Rolling on the client
**What people do:** Use `Math.random()` in the browser and post the result (Foundry's model).
**Why it's wrong:** Anyone can fudge it from devtools. Foundry's ecosystem has both fudge modules and anti-tamper modules because of this.
**Do this instead:** The client sends intent, the server rolls with a CSPRNG using rejection sampling (no modulo bias), and the roll record is immutable.

### Anti-Pattern 2: Sending secrets and hiding them in the UI
**What people do:** Send GM-only events or fields to everyone and `v-if` them away.
**Why it's wrong:** Devtools, network inspector, logs. Foundry's own GM/blind rolls "only half-hide" (placeholders, dice animations for everyone).
**Do this instead:** Filter at the server (`visibleTo`) on every outbound path. Store secrets in `gm_*` tables. Add tests that assert what a player payload must *not* contain.

### Anti-Pattern 3: "isGM" as a user flag, or AI as a special case
**What people do:** Put a boolean on the user, or add `if (ai)` branches in permission code.
**Why it's wrong:** The same person is GM in one table and player in another. An AI GM then needs parallel permission paths.
**Do this instead:** Role lives on the membership (seat). `can()` ignores `kind`.

### Anti-Pattern 4: Mutating feed history
**What people do:** Flip a hidden roll's visibility in place, or edit old messages to reveal.
**Why it's wrong:** Clients that already synced past that `seq` never see the change, and catch-up breaks.
**Do this instead:** Append a new event (`roll.revealed`, `message.edited` with a reference).

### Anti-Pattern 5: Business logic in Pinia stores or in Rust
**What people do:** Put dice parsing in a store action, or move networking and rules into Tauri commands.
**Why it's wrong:** Hard to test, cannot be shared with the server, ties the app to Tauri (blocks mobile/web).
**Do this instead:** Rules in `packages/core`. Stores and Rust stay thin.

### Anti-Pattern 6: Fixed-column character tables per system
**What people do:** One SQL column per attribute.
**Why it's wrong:** Every new system or template edit needs a migration, and the in-app template editor becomes impossible.
**Do this instead:** Versioned template JSON + `data_json` per character, validated by `core`.

### Anti-Pattern 7: Full event sourcing / CRDTs
**What people do:** Rebuild all state from events, or use CRDTs for "collaboration".
**Why it's wrong:** Large complexity cost for 2-7 users with a server that already serializes writes. No offline multi-writer merge is needed.
**Do this instead:** Event log for the feed + normal state rows, serialized per table.

### Anti-Pattern 8: Letting an LLM write numbers or secrets into public text
**What people do (v2):** Ask the model to "roll a d20" in prose, or to narrate with the whole context and trust it not to leak.
**Why it's wrong:** Fabricated rolls. Secret names leak into narration (the vault needed the `guarda-dos-segredos` name-check for exactly this).
**Do this instead:** Numbers only via dice tools. Before publishing AI narration, run a server-side check of `table`-audience text against known `gm_secrets` names (a port of the mod's idea). Flag, don't silently block.

### Anti-Pattern 9: Storing tokens or API keys in localStorage or tauri-plugin-store
**Why it's wrong:** Plain files and profile storage are readable by other software and show up in backups.
**Do this instead:** OS keychain through Rust (`keyring` crate), and the token never enters the JS heap longer than needed. In v2 server mode, keys are encrypted at rest on the server.

---

## Integration Points

### External services

| Service | Integration pattern | Notes |
|---------|---------------------|-------|
| Backend host + DB | HTTP + WS/SSE | **Depends on stack.** Needs: always-on (or fast wake), WebSocket or SSE, transactions or per-room serialization |
| Anthropic API (v2) | Server worker (recommended) or client direct | Client direct needs `anthropic-dangerous-direct-browser-access: true` for CORS, or call from Rust. Use prompt caching (5 min default, 1 h optional) and batching per AI turn |
| OS keychain | Rust `keyring` crate behind a Tauri command | Pick a stable service name; renaming it later orphans stored credentials |
| Deep links | `tauri-plugin-deep-link` + `tauri-plugin-single-instance` (deep-link feature) | Validate URLs. Typed code fallback is required |
| Auto-update | Tauri updater plugin, artifacts on GitHub Releases | The updater uses its own signing keypair, separate from paid code signing. SmartScreen still warns on first install (see PITFALLS) |
| Out-of-app notification (optional) | Discord webhook per table | Cheap way to reach friends when the app is closed |

### Internal boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| Vue views ↔ Pinia | Direct (reactive) | Views never call api or core directly, except pure formatting helpers |
| Pinia ↔ core | Direct function calls | Pure. All rules live here |
| Pinia ↔ api client | Async functions + `ingest` callback | The only path to the network |
| api client ↔ server | HTTP commands / catch-up, socket events | Versioned message envelope `{v, type, ...}` so old clients fail clearly after updates |
| SPA ↔ Rust | `invoke` + plugin JS APIs, only through `services/platform` | Keeps the SPA portable |
| Command handler ↔ core | Direct (same code) | `decide` is pure, the handler does I/O |
| Handler ↔ realtime hub | In-process publish (or DO-internal) | Hub applies `visibleTo` per seat |
| GM context builder ↔ gm_* repos | Read-only | Only GM seats or the AI runner may call it |
| AI runner ↔ command API | Same as any client, as the AI seat | No back doors |

---

## Suggested Build Order (dependencies)

Cross-cutting decisions go first because retrofitting them is the classic VTT rewrite (audience filtering and the event log especially).

| # | Component | Depends on | Why this position |
|---|-----------|-----------|-------------------|
| 0 | **core: dice parser + evaluator (seeded RNG), `can`, `visibleTo`, `mergeEvents`** + Vitest | nothing | Pure, quick to build, ends up in every later step. Port notation from `rolar.py` |
| 1 | **Walking skeleton:** Tauri shell + Vue SPA + platform adapter + server hello + device-token identity + keychain | 0, stack choice | Proves distribution (installer, SmartScreen/Kaspersky) and the client↔server path early |
| 2 | **Tables, memberships (seats), invites (code + deep link)** | 1 | Without a table there is nothing to play. The seat model must exist before any permission check |
| 3 | **Event log + command endpoint + stream + catch-up + read cursor** with a plain text feed (narration/action/OOC) | 2 | The backbone of live **and** async play. Test both modes from here on, with two clients |
| 4 | **Server dice:** free notation, public/hidden/blind, reveal, roll requests with sealed difficulty, "waiting on you" | 3 | Core value ("dados que ninguém forja"). Needs audience filtering, which is now in place |
| 5 | **Sheet templates:** schema + validation + safe formulas + in-app editor; characters + guided creation; roll from sheet; glossary tooltips | 0, 4 | Largest feature. Depends on dice and on per-table permissions |
| 6 | **Scene (public + gm side), entities + gm_secrets, GM screen via `buildGmContext`** | 3, 5 | Makes the GM role real. Builds the v2 context assembler for free |
| 7 | **Journal (GM + player summaries) and clues (private + shared board, promote)** | 3, 6 | Mostly CRUD on top of established patterns |
| 8 | **Async polish:** "since you were away" summary, tray + OS notifications, optional Discord webhook, feed pagination | 3-7 | Uses data that now exists |
| 9 | **Release:** updater, installer, onboarding for beginners, visual pass | all | — |
| v2 | **AI seat + runner**, key vault, tool mapping from command schemas, secret-leak check, AI template authoring | 2, 4, 6 | v1 already provides seats, commands, context and server dice |

Research flags: step 1 (hosting/realtime primitive, unsigned installer UX), step 5 (template schema + safe expression evaluator design: worth a dedicated phase research), v2 (runner hosting limits, cost model for async).

---

## Sources

- Foundry VTT, Dice article: four roll modes (public, GM/private, blind, self) and who can reveal each. https://foundryvtt.com/article/dice/ ; API `CONST.DICE_ROLL_MODES` https://foundryvtt.com/api/v13/variables/CONST.DICE_ROLL_MODES.html (MEDIUM: official docs, via search)
- "Actually Private Rolls" module: core modes "only half-hide" rolls; placeholders; 3D dice visible to all. https://foundryvtt.com/packages/fh-actually-private-rolls (MEDIUM)
- Foundry client-side RNG (MersenneTwister) and fudge/anti-tamper modules: https://foundryvtt.com/api/classes/foundry.dice.MersenneTwister.html , https://foundryvtt.com/packages/dice-rng-protector , https://foundryvtt.com/packages/fudge (MEDIUM: cross-checked across several package pages)
- Roll20 QuantumRoll: all rolling on server, signed results, client verifies. https://help.roll20.net/hc/articles/360037256594 , https://bloghub.roll20.net/posts/data-delve-dev-blog-1-introducing-quantumroll (MEDIUM)
- Tauri v2 deep linking (Windows args delivery, single-instance, install/runtime registration, spoofing caveat): https://v2.tauri.app/plugin/deep-linking/ (HIGH: official docs, fetched)
- Tauri v2 Stronghold page (no deprecation notice on the page itself): https://v2.tauri.app/plugin/stronghold/ ; keyring-in-Rust pattern: https://dev.to/jorrygo_dev/building-a-jira-time-tracker-with-tauri-how-i-stored-api-tokens-securely-46aj (LOW-MEDIUM: community)
- Cloudflare Durable Objects WebSocket Hibernation (room pattern, no duration billing while hibernated, 16 KB attachments): https://developers.cloudflare.com/durable-objects/best-practices/websockets/ (HIGH: official docs, fetched; relevant only if STACK picks it)
- Anthropic CORS header `anthropic-dangerous-direct-browser-access`: https://simonwillison.net/2024/Aug/23/anthropic-dangerous-direct-browser-access (MEDIUM)
- Claude API prompt caching (prefix order, 5-minute default / 1-hour TTL, mid-conversation system messages): bundled Claude API reference, `shared/prompt-caching.md` (HIGH)
- Project grounding: `.planning/PROJECT.md`; RPG vault `_contexto.md` (secrets folder, Cena atual / Cena.md split, session diary, mods `dados`, `guarda-dos-segredos`, `painel-da-cena`); `Work/Utils/scripts/rolar.py` (notation grammar to port)

---
*Architecture research for: friends-only VTT (Tauri + always-on server), human GM v1 / AI GM v2*
*Researched: 2026-12-15*
