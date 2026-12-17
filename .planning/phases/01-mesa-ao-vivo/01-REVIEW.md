---
phase: 01-mesa-ao-vivo
reviewed: 2026-12-17
depth: standard
parts: 2 (A server/core/scripts/CI/Tauri config, B desktop client)
files_reviewed: 174
files_reviewed_list:
  - .github/workflows/ci.yml
  - .gitignore
  - .npmrc
  - .prettierignore
  - .prettierrc.json
  - README.md
  - apps/server/package.json
  - apps/server/src/http/app.ts
  - apps/server/src/http/auth.ts
  - apps/server/src/http/cors.ts
  - apps/server/src/http/errors.ts
  - apps/server/src/http/ratelimit.ts
  - apps/server/src/http/routes/devices.ts
  - apps/server/src/http/routes/invites.ts
  - apps/server/src/http/routes/me.ts
  - apps/server/src/http/routes/tables.ts
  - apps/server/src/http/tokens.ts
  - apps/server/src/index.ts
  - apps/server/src/rooms/Directory.ts
  - apps/server/src/rooms/TableRoom.ts
  - apps/server/src/rooms/migrations.ts
  - apps/server/test/cors.test.ts
  - apps/server/test/helpers.ts
  - apps/server/test/invites.test.ts
  - apps/server/test/join.test.ts
  - apps/server/test/me.test.ts
  - apps/server/test/messages.test.ts
  - apps/server/test/presence.test.ts
  - apps/server/test/tables.test.ts
  - apps/server/test/tsconfig.json
  - apps/server/test/ws.test.ts
  - apps/server/tsconfig.json
  - apps/server/vitest.config.ts
  - apps/server/wrangler.jsonc
  - eslint.config.js
  - package.json
  - packages/core/package.json
  - packages/core/src/commands.ts
  - packages/core/src/errors.ts
  - packages/core/src/events.ts
  - packages/core/src/ids.ts
  - packages/core/src/index.ts
  - packages/core/src/invite.ts
  - packages/core/src/limits.ts
  - packages/core/src/messages.ts
  - packages/core/src/presence.ts
  - packages/core/src/protocol.ts
  - packages/core/src/responses.ts
  - packages/core/src/result.ts
  - packages/core/src/seats.ts
  - packages/core/src/text.ts
  - packages/core/src/zod.ts
  - packages/core/test/commands.test.ts
  - packages/core/test/events.test.ts
  - packages/core/test/invite.test.ts
  - packages/core/test/messages.test.ts
  - packages/core/test/presence.test.ts
  - packages/core/test/protocol.test.ts
  - packages/core/test/seats.test.ts
  - packages/core/test/text.test.ts
  - packages/core/tsconfig.json
  - packages/core/vitest.config.ts
  - scripts/check-pins.mjs
  - scripts/skeleton-check.mjs
  - scripts/smoke.mjs
  - scripts/with-local-worker.mjs
  - tsconfig.base.json
  - vitest.config.ts
  - apps/desktop/index.html
  - apps/desktop/package.json
  - apps/desktop/public/_headers
  - apps/desktop/src-tauri/Cargo.toml
  - apps/desktop/src-tauri/build.rs
  - apps/desktop/src-tauri/capabilities/default.json
  - apps/desktop/src-tauri/src/lib.rs
  - apps/desktop/src-tauri/src/main.rs
  - apps/desktop/src-tauri/tauri.conf.json
  - apps/desktop/tsconfig.json
  - apps/desktop/vite.config.ts
  - apps/desktop/src/components/class-merge.test.tsx
  - apps/desktop/src/components/ui/alert-dialog.tsx
  - apps/desktop/src/components/ui/avatar.tsx
  - apps/desktop/src/components/ui/badge.tsx
  - apps/desktop/src/components/ui/button.tsx
  - apps/desktop/src/components/ui/card.tsx
  - apps/desktop/src/components/ui/dialog.tsx
  - apps/desktop/src/components/ui/input.tsx
  - apps/desktop/src/components/ui/label.tsx
  - apps/desktop/src/components/ui/separator.tsx
  - apps/desktop/src/components/ui/sheet.tsx
  - apps/desktop/src/components/ui/skeleton.tsx
  - apps/desktop/src/components/ui/textarea.tsx
  - apps/desktop/src/components/ui/toggle-group.tsx
  - apps/desktop/src/components/ui/toggle.tsx
  - apps/desktop/src/components/ui/tooltip.tsx
  - apps/desktop/src/config.test.ts
  - apps/desktop/src/config.ts
  - apps/desktop/src/features/composer/Composer.test.tsx
  - apps/desktop/src/features/composer/Composer.tsx
  - apps/desktop/src/features/connection/ConnectionBanner.test.tsx
  - apps/desktop/src/features/connection/ConnectionBanner.tsx
  - apps/desktop/src/features/connection/banner.test.ts
  - apps/desktop/src/features/connection/banner.ts
  - apps/desktop/src/features/feed/DayDivider.tsx
  - apps/desktop/src/features/feed/EmptyFeed.tsx
  - apps/desktop/src/features/feed/FeedItem.test.tsx
  - apps/desktop/src/features/feed/FeedItem.tsx
  - apps/desktop/src/features/feed/FeedList.test.tsx
  - apps/desktop/src/features/feed/FeedList.tsx
  - apps/desktop/src/features/feed/MessageItem.test.tsx
  - apps/desktop/src/features/feed/MessageItem.tsx
  - apps/desktop/src/features/feed/MessageTime.tsx
  - apps/desktop/src/features/feed/NewMessagesButton.tsx
  - apps/desktop/src/features/feed/SystemLine.tsx
  - apps/desktop/src/features/feed/rows.test.ts
  - apps/desktop/src/features/feed/rows.ts
  - apps/desktop/src/features/feed/scroll.ts
  - apps/desktop/src/features/identity/NameDialog.test.tsx
  - apps/desktop/src/features/identity/NameDialog.tsx
  - apps/desktop/src/features/identity/NameLine.tsx
  - apps/desktop/src/features/invite/ConfirmInviteAction.tsx
  - apps/desktop/src/features/invite/CopyButton.tsx
  - apps/desktop/src/features/invite/InviteDialog.test.tsx
  - apps/desktop/src/features/invite/InviteDialog.tsx
  - apps/desktop/src/features/invite/link.ts
  - apps/desktop/src/features/participants/ParticipantRow.tsx
  - apps/desktop/src/features/participants/ParticipantsPanel.test.tsx
  - apps/desktop/src/features/participants/ParticipantsPanel.tsx
  - apps/desktop/src/features/participants/order.test.ts
  - apps/desktop/src/features/participants/order.ts
  - apps/desktop/src/features/tables/CreateTableDialog.tsx
  - apps/desktop/src/features/tables/CreateTableForm.tsx
  - apps/desktop/src/index.css
  - apps/desktop/src/lib/clipboard.test.ts
  - apps/desktop/src/lib/clipboard.ts
  - apps/desktop/src/lib/format.test.ts
  - apps/desktop/src/lib/format.ts
  - apps/desktop/src/lib/initials.test.ts
  - apps/desktop/src/lib/initials.ts
  - apps/desktop/src/lib/orderTables.test.ts
  - apps/desktop/src/lib/orderTables.ts
  - apps/desktop/src/main.tsx
  - apps/desktop/src/platform/browser.test.ts
  - apps/desktop/src/platform/browser.ts
  - apps/desktop/src/platform/index.ts
  - apps/desktop/src/platform/tauri.test.ts
  - apps/desktop/src/platform/tauri.ts
  - apps/desktop/src/platform/types.ts
  - apps/desktop/src/routes/CreateScreen.test.tsx
  - apps/desktop/src/routes/CreateScreen.tsx
  - apps/desktop/src/routes/JoinScreen.test.tsx
  - apps/desktop/src/routes/JoinScreen.tsx
  - apps/desktop/src/routes/StartGate.test.tsx
  - apps/desktop/src/routes/StartGate.tsx
  - apps/desktop/src/routes/TableScreen.test.tsx
  - apps/desktop/src/routes/TableScreen.tsx
  - apps/desktop/src/routes/TablesScreen.test.tsx
  - apps/desktop/src/routes/TablesScreen.tsx
  - apps/desktop/src/routes/WelcomeScreen.tsx
  - apps/desktop/src/routes/openErrorKind.ts
  - apps/desktop/src/routes/router.tsx
  - apps/desktop/src/services/api.ts
  - apps/desktop/src/services/prefs.ts
  - apps/desktop/src/services/socket.ts
  - apps/desktop/src/store/composerSlice.ts
  - apps/desktop/src/store/connectionSlice.ts
  - apps/desktop/src/store/hooks.ts
  - apps/desktop/src/store/identitySlice.ts
  - apps/desktop/src/store/store.ts
  - apps/desktop/src/store/tableSlice.ts
  - apps/desktop/src/store/tablesSlice.ts
  - apps/desktop/src/strings.test.ts
  - apps/desktop/src/strings.ts
  - apps/desktop/src/test/setup.ts
findings:
  critical: 3
  warning: 13
  info: 16
  total: 32
status: issues_found
---

> Merged from two parallel reviewers (part A numbered from 01, part B from 51). Excluded from scope: binary icons, Cargo.lock, generated worker-configuration.d.ts, .claude/CLAUDE.md.

# Phase 1: Code Review Report (Part A: server, core, scripts, CI, Tauri config)

**Reviewed:** 2026-12-17
**Depth:** standard
**Files Reviewed:** 79
**Status:** issues_found

## Summary

The authorization model holds up. The device id always comes from the Bearer token. Every room method checks the seat before it acts. WebSocket tickets are single-use, expire, live in the room's own SQLite (so a ticket from table A cannot open table B), and are consumed inside one transaction. The SQL is fully parameterized; the only interpolated fragment is the constant `EVENT_COLUMNS`. Room logic is synchronous inside `transactionSync`, so concurrent joins cannot race past `MAX_PLAYERS`. There is no `setInterval`, and presence comes from socket attachments plus the auto-response timestamp, so it survives hibernation. Client/server schemas in `packages/core` match what the routes return (checked shape by shape: device, table, snapshot, invite state, preview, join, revoke, ticket, posted message, my tables). Core tests pass (60/60).

The serious gap is about cost and availability, not access. A `TableRoom` is created, and its schema is written to storage, for **any** syntactically valid UUID that reaches `getByName`, including on the unauthenticated, unrate-limited WebSocket route. On the Workers Free plan this lets anyone fill the account's permanent storage and burn the daily write quota. Several authenticated write routes also have no rate limit. Smaller correctness issues: a table-name divergence on retried creates, invite-code allocation before authorization, unvalidated bodies crossing RPC, and errors being swallowed with no logging at all.

## Critical Issues

### CR-01: Any UUID creates a persistent TableRoom, including from the unauthenticated, unrate-limited WebSocket route

**File:** `apps/server/src/index.ts:16`, `apps/server/src/http/routes/tables.ts:122-129`, `apps/server/src/rooms/TableRoom.ts:102-105`, `apps/server/src/rooms/TableRoom.ts:346-359`, `packages/core/src/commands.ts:19`

**Issue:**
- `GET /api/tables/:tableId/ws` is public at the gate (`isPublic`) and has no `limitByIp`. The route only checks that `tableId` is a UUID and that `Upgrade: websocket` is present, then calls `TABLE_ROOM.getByName(tableId).fetch(...)`.
- For a UUID that was never a table, this instantiates a brand-new Durable Object. Its constructor unconditionally runs `runMigrations`: it creates `_meta`, `table_meta`, `seats`, `events`, `invites` and `ws_tickets` plus their indexes, and writes three `_meta` version rows. All of this happens before `fetch` rejects the ticket with 401.
- Each request therefore creates a permanent SQLite database: roughly a dozen b-trees, on the order of tens of KB, plus several billed row writes. Nothing ever deletes it, and the names cannot be enumerated afterwards for cleanup.
- The attacker needs no token, no ticket and no table: `GET /api/tables/<random-uuid>/ws` with `Upgrade: websocket`, repeated.
- On the Free plan (100k rows written per day, 5 GB storage per account, "exceeding a free limit returns errors"):
  - About 25k requests a day exhaust the write quota. Every message, join and table creation then fails for every user until 00:00 UTC.
  - A few days of requests fill storage permanently.
- The authenticated routes `/snapshot`, `/invite` (GET/POST/DELETE) and `/ws-ticket` do the same for any UUID. Device tokens are free to mint (`POST /api/devices`, 30/min/IP).
- `uuidSchema` (`z.uuid()`) accepts upper-case hex (verified: `6F9619FF-...` passes). `idFromName` is case-sensitive, so every real table also has a second "alias" object that gets created empty on access.

**Fix:**
1. Do not run the schema migrations in the constructor for an object that is not a table yet. Read paths should answer `table_not_found` without writing:
   ```ts
   constructor(ctx: DurableObjectState, env: Env) {
   	super(ctx, env);
   	this.sql = ctx.storage.sql;
   	// Only migrate an object that already holds a table; init() migrates a new one.
   	void ctx.blockConcurrencyWhile(async () => {
   		const exists = this.sql
   			.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '_meta'")
   			.toArray().length > 0;
   		if (exists) runMigrations(ctx.storage, TABLE_ROOM_MIGRATIONS);
   	});
   	ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
   }
   // init(): runMigrations(this.ctx.storage, TABLE_ROOM_MIGRATIONS) first, then the existing body.
   // meta()/fetch(): if _meta does not exist, return table_not_found / 401 without touching SQL.
   ```
2. Alternatively, or as well, have the Worker refuse unknown ids before `getByName`. `Directory.table_reservations` already records every real `table_id`, and a read-only lookup costs no writes.
3. Put `limitByIp` on the `/ws` route.
4. Canonicalize ids: `uuidSchema = z.uuid().transform((s) => s.toLowerCase())`, or reject upper case with `z.string().regex(/^[0-9a-f-]{36}$/)` combined with `z.uuid()`.

## Warnings

### WR-01: Authenticated write routes have no rate limit

**File:** `apps/server/src/http/routes/tables.ts:13`, `apps/server/src/http/routes/tables.ts:69`, `apps/server/src/http/routes/tables.ts:109`, `apps/server/src/http/routes/devices.ts:36`, `apps/server/src/http/ratelimit.ts:21`

**Issue:** Only `POST /messages` uses `limitByDevice`. Every route below writes storage and has no limit:
- `POST /api/tables`: a Directory reservation, a new TableRoom with its schema and three inserts, and a membership row.
- `POST /:tableId/invite`: a Directory insert, plus a room insert or a Directory delete.
- `POST /:tableId/ws-ticket`: a ticket insert. It also lets a member open unbounded sockets.
- `PATCH /api/devices/me`: a Directory update, then one RPC and one update in every room the device sits in.

Devices are cheap to mint, so these routes are open to the same quota exhaustion as CR-01, with permanent storage growth on `POST /api/tables`.

**Fix:** Add a per-device limiter to every mutating authenticated route. Reuse `MESSAGE_LIMITER`, or better add a stricter `WRITE_LIMITER` binding (for example 10/60 s) in `wrangler.jsonc`:
```ts
tables.post("/", limitWritesByDevice, async (c) => { ... });
tables.post("/:tableId/invite", limitWritesByDevice, ...);
tables.post("/:tableId/ws-ticket", limitWritesByDevice, ...);
devices.patch("/me", limitWritesByDevice, ...);
```

### WR-02: POST /invite writes to the Directory before checking authorization, and the release is not guaranteed

**File:** `apps/server/src/http/routes/tables.ts:69-85`, `apps/server/src/rooms/Directory.ts:72-92`

**Issue:**
- `allocateInviteCode(tableId)` inserts a row into the global `invite_codes` table before the room checks that the caller is the GM.
- Any authenticated device, including a non-member or someone using a random UUID, causes an insert and then a delete in the single global Directory on every call.
- If `room.setInvite` throws instead of returning a `Result` (RPC disconnect, object reset, an exception inside the transaction), the handler jumps to `onError`, `releaseInviteCode` never runs, and the code stays bound to that table forever.
- With an unknown or upper-case UUID (CR-01), that orphan points at an empty room.

**Fix:** Authorize first, then allocate, and release in a `finally`-style guard:
```ts
const room = c.env.TABLE_ROOM.getByName(tableId.data);
const allowed = await room.canManageInvites(c.var.device.deviceId); // read-only RPC
if (!allowed.ok) return errorResponse(c, allowed.error);
const allocated = await directory.allocateInviteCode(tableId.data, now);
if (!allocated.ok) return errorResponse(c, allocated.error);
let invite: Result<ActiveInvite> | undefined;
try {
	invite = await room.setInvite(c.var.device.deviceId, allocated.value.code, now);
} finally {
	if (!invite?.ok) await directory.releaseInviteCode(allocated.value.code);
}
```

### WR-03: Request bodies have no size limit, and the message body crosses RPC before validation

**File:** `apps/server/src/http/routes/tables.ts:101-103`, `apps/server/src/http/errors.ts:21-27`, `apps/server/src/rooms/TableRoom.ts:268-270`

**Issue:**
- `readJson` parses whatever arrives, up to the platform's request-size cap. No route uses Hono's `bodyLimit`.
- For messages, the Worker never validates the body. It forwards the raw `unknown` value through Durable Object RPC (structured clone), and `postMessageSchema` only runs inside the room.
- A member can send multi-MB JSON (60 per minute is allowed). The single-threaded room then spends time deserializing and validating it while every other request to that table waits, or the RPC fails on size and the response is an opaque 500.
- This also breaks the "Zod at the edge" pattern the other routes follow: `createTableSchema` and `renameDeviceSchema` are parsed in the Worker.
- `POST /api/devices` is public and has the same unbounded `c.req.json()`.

**Fix:** Parse in the route and pass only the typed value. Add a body limit to `/api/*`:
```ts
import { bodyLimit } from "hono/body-limit";
app.use("/api/*", bodyLimit({ maxSize: 64 * 1024, onError: (c) => errorResponse(c, "invalid_input") }));
// tables.ts
const parsed = postMessageSchema.safeParse(await readJson(c));
if (!parsed.success) return errorResponse(c, "invalid_input");
const posted = await room.postMessage(c.var.device.deviceId, parsed.data, Date.now());
```
Keep the schema check in the room as defense in depth if you want, but on already-small input.

### WR-04: Retrying a table creation with a different name leaves "my tables" permanently out of sync with the table

**File:** `apps/server/src/http/routes/tables.ts:21-41`, `apps/server/src/rooms/TableRoom.ts:112-115`, `apps/server/src/rooms/Directory.ts:48-66`

**Issue:**
- `reserveTable` is idempotent on `(deviceId, clientCmdId)` only.
- On a retry, `room.init` sees an existing `table_meta` and returns `{ created: false }`, keeping the **first** name.
- The route then upserts the membership with `parsed.data.name`, the **new** name, and replies 201.
- From then on, `GET /api/me/tables` shows one name and the table itself (snapshot, invite preview) shows another. No later code path reconciles them: `upsertMembership` on join uses the room's name, but the GM never joins.
- This happens whenever a client retries after a timeout with the same `clientCmdId` and the person edited the name in between. Retry-after-timeout is exactly the case `clientCmdId` exists for.

**Fix:** Make `init` return the stored name, and use it for the membership:
```ts
// TableRoom.init
if (existing) return ok({ created: false, name: existing.name });
...
return ok({ created: true, name: input.name });
// tables.ts
await directory.upsertMembership(deviceId, tableId, initialized.value.name, "gm", now);
```

### WR-05: `onError` discards every server error without logging anything

**File:** `apps/server/src/http/app.ts:16`

**Issue:**
- `app.onError((_err, c) => c.json({ error: "internal" }, 500))` keeps internals out of responses, which is good.
- But it also swallows the exception completely. Because the error is handled, the runtime does not record it as an uncaught exception either, so `wrangler tail` and Workers Logs show a plain 500 with no cause.
- Failures that are only visible this way: RPC failures to a room, SQL constraint errors such as the `UNIQUE (seat_id, client_cmd_id)` or `token_hash UNIQUE` collisions, and quota-exceeded errors from CR-01/WR-01.
- With the server deployed by hand and used by friends, a production failure cannot be diagnosed.
- T-01-06 forbids leaking messages and request data. It does not require zero signal.

**Fix:** Log a non-sensitive fingerprint only, without the message, stack, body or headers:
```ts
app.onError((err, c) => {
	console.error(JSON.stringify({ at: "onError", route: c.req.routePath, method: c.req.method, name: err?.name ?? "unknown" }));
	return c.json({ error: "internal" }, 500);
});
```

## Info

### IN-01: Names keep invisible and bidi format characters; message text keeps control characters

**File:** `packages/core/src/text.ts:2-4`, `packages/core/src/text.ts:15-21`, `packages/core/src/messages.ts:15-21`
**Issue:**
- `normalizeName` strips `\p{Cc}` but not `\p{Cf}` (U+200B zero-width space, U+202E right-to-left override, U+2066-2069 isolates). A display name can look identical to another seat's name, or reverse the text that follows it.
- `normalizeText` only fixes CR/LF and trims, so message bodies can carry NUL, ESC and bidi overrides.
- D-10 rendering prevents HTML injection, but spoofing in the feed and participant list remains possible.

**Fix:** In `normalizeName`, also drop `\p{Cf}`, or at least bidi controls and zero-width characters. In `normalizeText`, drop C0 controls except `\n` and `\t`, and drop bidi overrides. The client can additionally render names with `unicode-bidi: isolate`.

### IN-02: Snapshot and broadcast ignore the `audience` column

**File:** `apps/server/src/rooms/TableRoom.ts:452-455`, `apps/server/src/rooms/TableRoom.ts:501-511`
**Issue:**
- `events.audience` exists for Phase 2, but `snapshot()` selects every event and `broadcast()` fans every event out to every socket.
- No `viewFor(event, viewer)` exists yet. Phase 2 whispers or GM-only content therefore have to change two separate code paths, and forgetting one leaks hidden content.
- Correct for Phase 1, where everything is `'table'`.

**Fix:** Route both paths through one pure `viewFor` in `core` now, even though it currently returns everything.

### IN-03: No `webSocketMessage` handler and no limit on inbound frames

**File:** `apps/server/src/rooms/TableRoom.ts:379-396`
**Issue:**
- Only the exact frame `"ping"` is auto-answered without waking the object.
- Any other frame wakes the room, and the class has no `webSocketMessage`, so the runtime raises a missing-handler error on every such frame.
- Nothing closes a socket that keeps sending such frames, so a member's client bug, or a member on purpose, can keep the room awake (duration billing) and flood the logs.

**Fix:** Add `webSocketMessage(ws) { ws.close(1003, "commands go over HTTP"); }`. Commands never travel on the socket by design.

### IN-04: Every unknown /api route answers `table_not_found`

**File:** `apps/server/src/http/app.ts:17`
**Issue:**
- A route typo, or an installed app older than the server, gets `404 { error: "table_not_found" }`.
- That is indistinguishable from a deleted or wrong table. A client that drops the "last table" (D-13) on this code would act on a false signal.

**Fix:** Add a dedicated `not_found` code to `ERROR_CODES`, or answer the bare 404 with a generic code.

### IN-05: The installers built in Phase 1 have no updater configured

**File:** `apps/desktop/src-tauri/tauri.conf.json:1-46`
**Issue:** CI publishes a Windows installer on every push, and the README tells people to install it. STACK.md notes an updater cannot be added later to installs that lack it, so any Phase 1 install handed to a friend needs a manual reinstall once Phase 3 adds the updater.

**Fix:** Either hand out only the web version until Phase 3, or document in the README that Phase 1 installers are test builds to be reinstalled.

### IN-06: GitHub Actions are pinned to mutable major tags

**File:** `.github/workflows/ci.yml:18-19`, `.github/workflows/ci.yml:34-35`, `.github/workflows/ci.yml:41`
**Issue:** `actions/checkout@v7`, `setup-node@v7` and `upload-artifact@v7` can change under the same tag. Risk is low here (`permissions: contents: read`, no secrets), but the job builds the installer that friends run.

**Fix:** Pin each action to a commit SHA, with the tag in a comment.

### IN-07: Credential Manager commands are synchronous and run on the main thread

**File:** `apps/desktop/src-tauri/src/lib.rs:10-35`
**Issue:** Tauri 2 runs non-`async` commands on the main thread. A slow Credential Manager call, for example when the vault is locked or an antivirus hooks it (Kaspersky is a known factor), freezes the window.

**Fix:** Declare the commands `async fn` (or use `tauri::async_runtime::spawn_blocking`) so the keyring calls leave the UI thread.

### IN-08: `quote()` in with-local-worker does not escape correctly for cmd.exe

**File:** `scripts/with-local-worker.mjs:34-36`, `scripts/with-local-worker.mjs:107`
**Issue:**
- `%` is in the "safe" class, so `%VAR%` gets expanded by cmd.exe.
- The `\"` escape is POSIX-style, and cmd.exe does not honour it.
- Arguments only come from fixed `package.json` scripts today, so this is latent rather than exploitable.

**Fix:** Spawn without `shell: true` (`spawn(command[0], command.slice(1), …)`, with `.cmd` resolution on Windows), or drop `%` from the safe set.

### IN-09: `seats.kind` has no CHECK constraint and row values are blindly cast

**File:** `apps/server/src/rooms/migrations.ts:229`, `apps/server/src/rooms/TableRoom.ts:79-85`
**Issue:**
- `role` is constrained by `CHECK (role IN ('gm','player'))`, but `kind` is not.
- `toSeat` and `toEvent` cast DB strings to the enums. Bad data would reach clients, whose `serverMessageSchema` would then drop the whole `seats` message.

**Fix:** In a future migration (v4), add `CHECK (kind IN ('human','ai'))`, or parse rows with `seatSchema` before sending them.

---

_Reviewed: 2026-12-17_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

---

# Phase 01: Code Review Report — Part B (desktop client)

**Reviewed:** 2026-12-17T10:50:00Z
**Depth:** standard
**Files Reviewed:** 95
**Status:** issues_found

## Summary

Reviewed the whole React client: services (apiFetch, socket, prefs), the five Redux slices, the
routes, every feature component, the platform layer, strings and the shadcn copies (only for
visible text and behavior, not formatting). The desktop suite passes (`npx vitest run`: 25 files,
192 tests), so the findings below are things the tests do not cover.

The good parts: there is no `dangerouslySetInnerHTML` or `innerHTML` anywhere, and message bodies,
names and table names render as React text nodes. Commands go over HTTP with idempotent
`clientCmdId`, the WebSocket queue is disabled, the token never goes into a URL, the 401 handler
and the hash router are wired once, and all visible text is pt-BR, including the sr-only "Fechar"
in the shadcn dialog and sheet.

The main problem is in `tableSlice`. Its actions (`snapshotLoaded`, `eventsReceived`) carry no
table id, and `openTable.pending` resets `tableId` to `null`. Two bugs follow from that:

1. A late answer from one table can land in another table's state.
2. On the first open of a table, events pushed by the socket before the first snapshot arrives
   are thrown away.

Both break the D-11 promise in `socket.ts` ("nothing is lost or shown twice"). The warnings are
about reconnect UX, identity edge cases, invite safety, and request hanging.

## Critical Issues

### CR-51: Table state takes in answers from another table (late snapshot or post lands in the wrong feed)

**File:** `apps/desktop/src/store/tableSlice.ts:33-44, 50-63, 73-79` (also `apps/desktop/src/features/composer/Composer.tsx:71-72`)
**Issue:** `openTable` always dispatches `snapshotLoaded(snapshot)` and calls `markOpened()`,
even when the user is no longer on that table. `snapshotLoaded` and `eventsReceived` do not check
that the payload belongs to the table on screen. A concrete sequence:

1. The user opens table A on a slow network and clicks "Minhas mesas" before the snapshot
   arrives.
2. They open table B. `openTable(B).pending` resets the slice.
3. A's `getSnapshot` resolves after B's, and `snapshotLoaded(A)` replaces the state. The screen
   at `/mesa/B` now shows A's name, seats and feed, while `<Composer tableId={B}>` posts to B.
4. B's live socket events go through `eventsReceived` into A's array. `mergeEvents` keys only by
   `seq`, so B's event #15 silently replaces A's event #15.
5. `markOpened(A)` also makes A the table the app reopens at the next start (D-13), not B.

The Composer has the same leak. A `postMessage` that resolves after the user left table A runs
`dispatch(eventsReceived([event]))` into whatever table is loaded at that moment. Nothing in the
slice is keyed by table, so a wrong feed can be shown and mixed until the next reconnect.
**Fix:** Key every table action by table id and drop anything that is not for the current table:
```ts
// tableSlice.ts
.addCase(openTable.pending, (state, action) => {
  if (state.tableId !== action.meta.arg) Object.assign(state, initialState);
  state.tableId = action.meta.arg;          // the table being opened, set right away
  state.status = "loading";
  state.loadError = null;
})
snapshotLoaded: (state, { payload }) => {
  if (state.tableId !== null && state.tableId !== payload.table.id) return; // stale answer
  ...
},
eventsReceived: (state, action: PayloadAction<{ tableId: string; events: TableEvent[] }>) => {
  if (state.tableId !== action.payload.tableId) return;
  state.events = mergeEvents(state.events, action.payload.events);
},
// openTable thunk: only markOpened when getState().table.tableId === tableId after the await
```
Pass `tableId` from `socket.ts` and `Composer.tsx` in `eventsReceived`, `seatsUpdated` and
`presenceChanged`.

### CR-52: On the first open of a table, events pushed before the first snapshot are dropped

**File:** `apps/desktop/src/store/tableSlice.ts:52-57, 73-76`; `apps/desktop/src/services/socket.ts:74-84`
**Issue:** `openTable.pending` resets the slice with `tableId: null` (`initialState`). Messages
that the socket pushes while the first snapshot is in flight are merged into `events` by
`eventsReceived`. When the snapshot then arrives, `sameTable` is `null === table.id`, which is
false, so `state.events = mergeEvents([], events)` discards them.

Any event committed after the server read that snapshot but delivered before its response does
not appear. The socket's own snapshot (requested on `open`) can have been read before the event
too, so the message stays missing until the next reconnection.

In a live session, a message sent by another player in the first second after someone opens the
table never shows up for them. The comment in `socket.ts:74-76` promises the opposite ("nothing
is lost").
**Fix:** Set `state.tableId = action.meta.arg` in `openTable.pending` (same change as CR-51). Then
`sameTable` is true for the first snapshot and pushed events are merged instead of overwritten.
Add a test: `openTable.pending('t1')`, then `eventsReceived([seq 5])`, then
`snapshotLoaded({ table: t1, events: [seq 1..4] })`; the slice must hold seqs 1 to 5.

## Warnings

### WR-51: "Tentar agora" does not start an attempt while partysocket is in its backoff wait

**File:** `apps/desktop/src/services/socket.ts:21-25`
**Issue:** `reconnectNow()` dispatches `retryRequested` (which restarts the 30 s count in the
band) and calls `activeSocket.reconnect()`. Inside partysocket 1.3.0 (`dist/ws.js:232-246,
338-352`), `reconnect()` calls `_connect()`. That returns at once when `_connectLock` is held, and
the lock is held for the whole `_wait()` backoff delay.

After 30 s of failures that delay is close to `maxReconnectionDelay` (10 s), so the click usually
does nothing until the pending wait ends. The band, though, switches back to "Tentando
reconectar…" for another 30 s, so the button looks like it worked when it did not.
**Fix:** Build the socket with explicit delays and force a fresh instance on "Tentar agora".
For example, keep the options in one place and, in `reconnectNow`, close the current socket and
call `connectTable(tableId)` again (restart the connection in the store-facing service). Another
option is lowering `maxReconnectionDelay` (e.g. 5000). Add a test that `reconnectNow` during a
pending backoff produces a new WebSocket within a short time.

### WR-52: A late 401 from the old token can delete a device that was just created

**File:** `apps/desktop/src/services/api.ts:66-97`; `apps/desktop/src/store/store.ts:42-48`
**Issue:** The unauthorized handler forgets "the device" without checking that the token that got
the 401 is still the stored one. On S2/S3 with a stale token:

1. `loadIdentity` (mount) and the submit's `ensureDevice` each call `GET /api/devices/me`.
2. The submit path gets its 401 first, clears the token and calls `createDevice`, which stores
   the new token.
3. The slower `loadIdentity` 401 then arrives and runs `forgetDevice()`. That runs
   `tokenStore.clear()` on the new token and sets identity to anonymous.

The same can happen with any slow in-flight request (`loadMyTables` runs in parallel with
`loadIdentity` on S4). The person ends up with a seat on a device whose token is gone.
**Fix:** Pass the token the request used to the handler and only forget when it is still current:
```ts
if (response.status === 401 && code !== "ticket_invalid") {
  if ((await platform.tokenStore.get()) === token) onUnauthorized?.();
  throw new ApiError("unauthorized");
}
```

### WR-53: When the first identity check fails, the forms ask for a name and then throw away what was typed

**File:** `apps/desktop/src/store/identitySlice.ts:42-47, 53-65, 113-117`; `apps/desktop/src/routes/JoinScreen.tsx:98-99, 176`; `apps/desktop/src/features/tables/CreateTableForm.tsx:52-53, 85`
**Issue:** If `GET /api/devices/me` has no answer at startup, `loadIdentity.rejected` sets
`checked: true` and leaves `status: "unknown"`. The `condition` (`!checked`) means it is never
retried in this session. Three things follow:

1. S4 never shows "Você: {nome}", so "Trocar nome" (D2) is unreachable until the app restarts.
2. S2/S3 see `knownName === null` and show the required "Seu nome" field.
3. On submit, `ensureDevice` finds the existing device (`identify()` succeeds now) and returns it,
   silently ignoring the name the person typed.
**Fix:** Let `loadIdentity` retry when `status === "unknown"` (condition
`!identity.loading && identity.status === "unknown"`). In `ensureDevice`, when an existing device
is found but the form showed the name field with a different normalized name, call
`renameDevice(displayName)` (or show the known name instead of asking).

### WR-54: A failed invite load shows "Gerar convite", which replaces the active code without confirmation

**File:** `apps/desktop/src/features/invite/InviteDialog.tsx:58-73, 116, 141-151`
**Issue:** When `getInvite` fails (network blip), `state` stays `null` and `loading` becomes
false. The dialog then renders the "no invite" view with the primary "Gerar convite" button,
next to the error. If the table has an active code, clicking it calls `createInvite`, which on
the server revokes the active code (D-19).

So the GM invalidates the code the group already received, with no confirmation. The UI-SPEC
says every invite change asks before acting.
**Fix:** Keep a distinct load-failed state. On a failed load, show the error with a "Tentar de
novo" that re-runs `getInvite`, not the generate button:
```tsx
{loading ? <Skeleton/> : loadFailed ? <RetryLoad onRetry={reload}/> : invite ? <ActiveInviteView/> : <GenerateButton/>}
```

### WR-55: A failed `openTable` overrides a table the socket already loaded

**File:** `apps/desktop/src/store/tableSlice.ts:80-83`; `apps/desktop/src/routes/TableScreen.tsx:116-126`
**Issue:** Two paths load the same snapshot: `openTable` from the screen effect and the socket's
`open` handler. If the socket's snapshot arrives first (`status: "ready"`) and the `openTable`
request then fails (timeout, transient 5xx), `openTable.rejected` sets `status: "error"`. The
working table, with a live socket, is replaced by "Não foi possível abrir a mesa". The reverse
order heals itself; this one does not until the person clicks retry.

`markOpened` runs inside the same `try` (`tableSlice.ts:39`), so a `localStorage` failure also
turns a loaded table into an error.
**Fix:** In `openTable.rejected`, ignore the rejection when `state.status === "ready"` for the
same `tableId`. Move `markOpened` out of the `try` or wrap it on its own.

### WR-56: JoinScreen keeps the old code when the link changes while it is mounted

**File:** `apps/desktop/src/routes/JoinScreen.tsx:83-86, 122-127`
**Issue:** `code` and `preview` are seeded from `params.code` only on mount, and the preview
effect runs once (`[]`). Moving from `#/entrar/AAAAAA` to `#/entrar/BBBBBB` (pasting the new
invite link into the same tab, or a future deep link) stays on the same route element. React
Router does not remount it, so the screen keeps the old code and its preview. The likely case is
exactly the bad one: the first invite expired, the GM sends a new link, and the person still sees
"Este convite venceu…" with the old code.
**Fix:** Key the screen by the param in the router so a new link remounts it:
```tsx
function JoinRoute() { const { code } = useParams(); return <JoinScreen key={code ?? ""} />; }
```
Or sync `code` and the preview in an effect on `params.code`.

### WR-57: Pasting the app's own invite message into the code field gives a format error

**File:** `apps/desktop/src/routes/JoinScreen.tsx:141-142` (via `packages/core/src/invite.ts:24-30`)
**Issue:** `extractInviteCode` keeps everything after `#/entrar/` up to the next `/` or `?`. The
message the app puts on the clipboard for Discord/WhatsApp (`strings.invite.message`) continues
after the link: "… #/entrar/K7M3QX — ou, no app, usa o código K7M-3QX. Vale até …". That text has
no `/` or `?`, so the "code" becomes `K7M3QX—OU,NOAPP,…`, and `hasFormatProblem` immediately shows
"O código tem 6 letras e números…". The same happens with a link followed by `)`, `.` or `>`,
which chat apps often add. A friend who copies the whole message, a natural move for beginners,
cannot join from it.
**Fix:** In core, take only the code-shaped prefix after the marker. For example, normalize the
rest, then match `new RegExp(`^[${INVITE_ALPHABET}]{${INVITE_CODE_LENGTH}}`)` and return the match
(or the normalized rest when there is no match). Add a JoinScreen test that pastes
`strings.invite.message(...)`. Part A owns `invite.ts`; this item is about the S2 behavior it
causes.

### WR-58: No request timeout, so a hung request leaves the app on a blank screen

**File:** `apps/desktop/src/services/api.ts:71-80`; `apps/desktop/src/routes/StartGate.tsx:54-55`
**Issue:** `apiFetch` calls `fetch` with no `AbortSignal`. When the server is unreachable without
a quick reset (captive portal, a half-open Wi-Fi, an antivirus holding the connection: Kaspersky
is expected per CLAUDE.md), the request can hang for tens of seconds to minutes. `StartGate`
renders `null` until `loadIdentity` settles, so the installed app opens on an empty window with
no text and no retry. "Criar mesa", "Entrar na mesa" and "Salvar nome" stay on their spinners the
same way.
**Fix:** Add a timeout to every request and map it to `network`:
```ts
response = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(15_000) });
```
Have StartGate render a minimal loading state (Skeleton or "Conectando…") instead of `null`.

## Info

### IN-51: The `"failed"` connection status is dead state

**File:** `apps/desktop/src/store/connectionSlice.ts:4, 36`; `apps/desktop/src/features/connection/banner.ts:14`
**Issue:** Nothing dispatches `connectionChanged("failed")`. The failed band is derived from time
in `bannerState`. The `status !== "failed"` guard in `connectionLost` and the first branch of
`bannerState` are unreachable.
**Fix:** Drop `"failed"` from `ConnectionStatus`, or document who sets it.

### IN-52: `forgetDevice` leaves the previous device's tables and feed in the store

**File:** `apps/desktop/src/store/identitySlice.ts:76-84`
**Issue:** After a 401, `tables.items` and the `table` slice still hold the old device's data.
`hasTables` in JoinScreen and CreateScreen then sends "Voltar" to `/mesas`, which falls through
to S1.
**Fix:** Have `tablesSlice` and `tableSlice` reset on `identity/forget` (extraReducers on
`forgetDevice.pending` or on `deviceForgotten`).

### IN-53: Each message timestamp shows two tooltips and can't be reached by keyboard

**File:** `apps/desktop/src/features/feed/MessageTime.tsx:12-24`
**Issue:** `<time title={full}>` and the Radix tooltip (delay 0) show the same text together on
hover. The `<time>` element cannot receive focus, so the Radix tooltip never opens from the
keyboard. Each row also creates its own `TooltipProvider`.
**Fix:** Keep one mechanism. Either the `title` only, or the Radix tooltip on a focusable trigger
(`tabIndex={0}`), without the `title`.

### IN-54: The fallback textarea grabs focus on every re-render

**File:** `apps/desktop/src/features/invite/InviteDialog.tsx:298-301`
**Issue:** The inline ref callback is a new function on every render. React calls it again each
time, so `focus()` and `select()` run whenever the parent re-renders (e.g. a failed
regenerate/revoke sets `pending`/`error`), taking focus away from where the GM is.
**Fix:** Use a stable ref plus a `useEffect` on `fallback === "message"`.

### IN-55: Limits are hardcoded in the UI instead of coming from the core constants

**File:** `apps/desktop/src/features/tables/CreateTableForm.tsx:113`; `apps/desktop/src/features/identity/NameLine.tsx:63`; `apps/desktop/src/features/identity/NameDialog.tsx:81`; `apps/desktop/src/strings.ts:81, 95, 217`
**Issue:** `maxLength={60}` and `maxLength={32}`, "7 dias", "6 de 6 jogadores" and "6 jogadores"
duplicate `MAX_TABLE_NAME_CHARS`, `MAX_DISPLAY_NAME_CHARS`, `INVITE_TTL_DAYS` and `MAX_PLAYERS`
from `@rpg/core`. A change in core silently diverges from the form limits and the copy.
**Fix:** Import the constants and interpolate them in `strings.ts`.

### IN-56: The formatted code input moves the caret to the end on edits in the middle

**File:** `apps/desktop/src/routes/JoinScreen.tsx:223, 226`
**Issue:** `value={formatInviteCode(code)}` adds or removes the hyphen on each keystroke, so
editing in the middle of the code (fixing a typo) puts the caret at the end.
**Fix:** Keep the caret position in `onChange` (compute its index relative to the normalized code
and restore it with `setSelectionRange` in a layout effect), or accept it and note it in the
UI-SPEC.

### IN-57: The `lastOpenedAt` map grows without limit

**File:** `apps/desktop/src/services/prefs.ts:43-48`
**Issue:** `markOpened` only adds entries, and a table that no longer exists (D-13 path in
`TableScreen.tsx:129-133`) clears `lastTableId` but not its entry in the map.
**Fix:** Delete the entry when the table is gone, or prune the keys missing from `getMyTables()`
when S4 loads.

---

_Reviewed: 2026-12-17T10:50:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
