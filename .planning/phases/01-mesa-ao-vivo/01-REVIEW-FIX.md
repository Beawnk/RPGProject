---
phase: 01-mesa-ao-vivo
fixed_at: 2026-12-17T11:20:00Z
review_path: .planning/phases/01-mesa-ao-vivo/01-REVIEW.md
iteration: 1
findings_in_scope: 16
fixed: 16
skipped: 0
status: all_fixed
---

# Phase 01: Code Review Fix Report

**Fixed at:** 2026-12-17T11:20:00Z
**Source review:** .planning/phases/01-mesa-ao-vivo/01-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 16 (3 Critical, 13 Warning; Info out of scope)
- Fixed: 16 (CR-51 and CR-52 share one commit: the review gives them the same fix)
- Skipped: 0

**Where verification ran:** in the main checkout (`S:\Documentos\Code\RPGProject`, branch `master`). No worktree was used, as the caller asked. No dependency was added, `wrangler.jsonc` was not touched, and nothing was deployed, pushed or built with Tauri.

**Final gate (repo root, after the last commit):**
- `npm run check:pins`: ok (4 manifests)
- `npm run typecheck`: ok (core, server, server tests, desktop)
- `npm run lint`: ok
- `npx vitest run`: 47 files, **360 tests passed** (321 before the fixes)
- `prettier --check` on every file changed by the fixes: ok

## Fixed Issues

### CR-01: Any UUID creates a persistent TableRoom, including from the unauthenticated, unrate-limited WebSocket route

**Files modified:** `apps/server/src/rooms/TableRoom.ts`, `apps/server/src/http/ratelimit.ts`, `apps/server/src/http/routes/tables.ts`, `packages/core/src/commands.ts`, `packages/core/test/commands.test.ts`, `apps/server/test/unknown-table.test.ts` (new)
**Commit:** b178714
**Applied fix:**
- The constructor checks `sqlite_master` (read-only) and runs migrations only when the object already has `_meta`. `init()`, the authenticated create path, is the only place that creates the schema.
- On an object without a schema:
  - `meta()` returns undefined without SQL;
  - `setInvite`/`revokeInvite`/`join` answer `table_not_found` before opening a transaction;
  - `renameSeat` answers `renamed: false`;
  - `fetch` answers 401 `ticket_invalid`.
- `uuidSchema` lower-cases the id, so an upper-case spelling reaches the real room, not an empty alias.
- `GET /:tableId/ws` has `limitSocketsByIp`: the existing `PUBLIC_LIMITER`, keyed `ws:<ip>`, so reconnects never share the join/preview bucket.
- I chose not to consult the Directory before the room. With the room-side refusal an unknown id writes nothing, and a Directory lookup would add one RPC to every snapshot, ticket and upgrade.
- Tests run in workerd and check `sqlite_master` is empty after:
  - a public upgrade, and the five authenticated routes (snapshot, invite GET/POST/DELETE, ws-ticket), for an unknown UUID;
  - a snapshot read through the upper-case id of a real table (no empty alias is created).
- Also tested: the 31st upgrade from one IP gets 429, and the core `uuidSchema` lower-cases.
- **Status: fixed.** All of these tests failed against the old `TableRoom`.

### CR-51: Table state takes in answers from another table (late snapshot or post lands in the wrong feed)

**Files modified:** `apps/desktop/src/store/tableSlice.ts`, `apps/desktop/src/services/socket.ts`, `apps/desktop/src/features/composer/Composer.tsx`, `apps/desktop/src/store/tableSlice.test.ts` (new), `apps/desktop/src/services/socket.test.ts` (new), `apps/desktop/src/features/feed/FeedList.test.tsx`, `apps/desktop/src/features/participants/ParticipantsPanel.test.tsx`
**Commit:** b622332
**Applied fix:**
- `eventsReceived`, `seatsUpdated` and `presenceChanged` now carry `{ tableId, ... }`. The socket and the Composer pass it.
- The slice drops actions for another table. Ids are compared case-insensitively, because the server's ids are lower case.
- `snapshotLoaded` drops a snapshot of another table, and `openTable.rejected` ignores a failure for a table the person already left.
- The thunk calls `markOpened` only when the table is still the current one.
- Tests:
  - slice: a late snapshot, pushes and a failure for table A while B is on screen;
  - thunk: a late A answer does not become the last table;
  - socket (fake partysocket): a stopped socket's late snapshot and push do not reach B.
- **Status: fixed, requires human verification** (state logic: open table A, go back and open B on a slow network).

### CR-52: On the first open of a table, events pushed before the first snapshot are dropped

**Files modified:** same as CR-51
**Commit:** b622332 (shared with CR-51)
**Applied fix:** `openTable.pending` sets `tableId` to the table being opened. The first snapshot then merges with the events the socket already pushed, instead of replacing them. Tests:
- slice: the review's sequence `pending(t1)` → `eventsReceived(seq 5)` → `snapshotLoaded(1..4)` gives seqs 1 to 5;
- socket: same scenario through `connectTable`.

**Status: fixed, requires human verification** (state logic).

### WR-01: Authenticated write routes have no rate limit

**Files modified:** `apps/server/src/http/ratelimit.ts`, `apps/server/src/http/routes/tables.ts`, `apps/server/src/http/routes/devices.ts`, `apps/server/test/ws.test.ts`
**Commit:** aaf4ce1
**Applied fix:**
- New `limitWritesByDevice` on the existing `MESSAGE_LIMITER` binding, keyed `write:<deviceId>`. That gives 60 writes per 60 s per device, in a bucket separate from messages.
- Applied to `POST /api/tables`, `POST` and `DELETE /:tableId/invite`, `POST /:tableId/ws-ticket` and `PATCH /api/devices/me`.
- **No new binding:** the stricter `WRITE_LIMITER` the review suggested would need a `wrangler.jsonc` change and a deploy check.
- Tests: the 61st write from one device gets 429 and messages still post; renames and table creation share the budget.

### WR-02: POST /invite writes to the Directory before checking authorization, and the release is not guaranteed

**Files modified:** `apps/server/src/http/routes/tables.ts`, `apps/server/src/rooms/TableRoom.ts`, `apps/server/test/join.test.ts`
**Commit:** 5c0e77f
**Applied fix:**
- New read-only RPC `TableRoom.canManageInvites`. The route calls it before `allocateInviteCode`.
- `setInvite` runs inside `try/finally`, which releases the code when the room refuses or the call throws.
- Test: refused POSTs from a player, a stranger and an unknown table leave only the GM's real code in `invite_codes`.

### WR-03: Request bodies have no size limit, and the message body crosses RPC before validation

**Files modified:** `apps/server/src/http/app.ts`, `apps/server/src/http/routes/tables.ts`, `apps/server/test/messages.test.ts`
**Commit:** 950aad5
**Applied fix:**
- `bodyLimit` from `hono/body-limit` (part of the already-installed `hono`, so no new dependency) caps every `/api/*` body at 64 KiB. A bigger body gets 400 `invalid_input`.
- `POST /messages` parses with `postMessageSchema` in the Worker and passes only `parsed.data` to the room. The room keeps its own check as defense in depth.
- Tests use valid JSON padded with whitespace, so only the size limit can refuse it:
  - an oversized message body is refused and the room writes nothing;
  - an oversized `POST /api/devices` is refused;
  - an 8,000-character message is still accepted.

### WR-04: Retrying a table creation with a different name leaves "my tables" permanently out of sync with the table

**Files modified:** `apps/server/src/rooms/TableRoom.ts`, `apps/server/src/http/routes/tables.ts`, `apps/server/test/tables.test.ts`
**Commit:** c90cb16
**Applied fix:** `init()` returns `{ created, name }`, with the stored name on a retry, and the route upserts the membership with that name. Test: a retry with the same `clientCmdId` and an edited name keeps the first name in both the snapshot and `/api/me/tables`.

### WR-05: `onError` discards every server error without logging anything

**Files modified:** `apps/server/src/http/app.ts`, `apps/server/test/onerror.test.ts` (new)
**Commit:** 0e9b036
**Applied fix:**
- `onError` logs one JSON line: `{ at, method, route, name }`.
  - `route` is the matched pattern, from `routePath(c, -1)` in `hono/route`, so no table id or code gets in.
  - `name` is the error class. The message, stack, body and headers are never logged.
- `c.req.routePath`, from the review, does not exist in Hono 5. The `hono/route` helper replaces it.
- Test: a throwing route answers `{ error: "internal" }`. The log line holds only those four fields and does not contain the message or the id.

### WR-51: "Tentar agora" does not start an attempt while partysocket is in its backoff wait

**Files modified:** `apps/desktop/src/services/socket.ts`, `apps/desktop/src/services/socket.test.ts`
**Commit:** 99017ad
**Applied fix:**
- I confirmed the cause in `node_modules/partysocket/dist/ws.js`: `_connect` returns while `_connectLock` is held during `_wait()`.
- `connectTable` now builds each socket through an inner `open()`, and only the current socket of a live connection talks to the store.
- `reconnectNow()` calls `restart()`, which opens a fresh socket at once and closes the old one.
- Tests (fake partysocket):
  - "Tentar agora" after a drop creates a new socket right away and closes the old one without calling its `reconnect()`;
  - the replaced socket's late close no longer changes the status;
  - nothing happens after leaving the table.

### WR-52: A late 401 from the old token can delete a device that was just created

**Files modified:** `apps/desktop/src/services/api.ts`, `apps/desktop/src/store/identitySlice.ts`, `apps/desktop/src/routes/TablesScreen.test.tsx`
**Commit:** 569e68e
**Applied fix:**
- `apiFetch` calls the unauthorized handler only when the stored token is still the one the request used.
- `identify()` had the same race: it cleared the token on its own 401. It now clears the token only when it is still the one that got the 401.
- Tests: a 401 that arrives after the token was replaced calls no handler and keeps the new token; a slow `loadIdentity` does not clear a newer token.

### WR-53: When the first identity check fails, the forms ask for a name and then throw away what was typed

**Files modified:** `apps/desktop/src/store/identitySlice.ts`, `apps/desktop/src/store/identitySlice.test.ts` (new)
**Commit:** db89bda
**Applied fix:**
- `loadIdentity` now runs while `status === "unknown"`, instead of only before the first check, so the next screen asks again.
- The "settled while in flight" guard in `loadIdentity.fulfilled` now checks `status !== "unknown"`; the old `checked` check would have blocked every retry.
- When `ensureDevice` finds an existing device and the typed name (normalized) differs, it renames the device to that name.
- Tests:
  - a failed check is retried, and a known identity is not fetched again;
  - a different typed name triggers the rename (PATCH);
  - the same name does not.
- **Status: fixed, requires human verification** (state logic: start the app offline, then open S2 or S3).

### WR-54: A failed invite load shows "Gerar convite", which replaces the active code without confirmation

**Files modified:** `apps/desktop/src/features/invite/InviteDialog.tsx`, `apps/desktop/src/strings.ts`, `apps/desktop/src/features/invite/InviteDialog.test.tsx`
**Commit:** bf89ff9
**Applied fix:**
- New `loadFailed` state. The dialog then shows only the error ("Não foi possível carregar o convite. Verifique sua internet e tente de novo.") and a "Tentar de novo" button that reads the invite again.
- "Gerar convite", the intro and the "last expired" line stay hidden in that state.
- The new texts are in `strings.invite`.
- Test: a failed load offers no "Gerar convite"; retry loads the active code; `createInvite` is never called.

### WR-55: A failed `openTable` overrides a table the socket already loaded

**Files modified:** `apps/desktop/src/store/tableSlice.ts`, `apps/desktop/src/store/tableSlice.test.ts`
**Commit:** aeb0274
**Applied fix:**
- `openTable.rejected` is ignored when the same table is already `ready`.
- `markOpened` runs outside the request's `try`, wrapped on its own, so a storage failure never fails the open.
- Tests: a rejection after the socket's snapshot keeps the table; a throwing `localStorage.setItem` still opens the table.
- **Status: fixed, requires human verification** (state logic).

### WR-56: JoinScreen keeps the old code when the link changes while it is mounted

**Files modified:** `apps/desktop/src/routes/JoinScreen.tsx`, `apps/desktop/src/routes/router.tsx`, `apps/desktop/src/routes/JoinScreen.test.tsx`
**Commit:** 72dc250
**Applied fix:** New `JoinRoute` renders `<JoinScreen key={code ?? ""} />`, and the router uses it for `/entrar` and `/entrar/:code`. Test: navigating from `/entrar/K7M3QX` (expired) to `/entrar/ABC234` shows the new code and the new preview. The same test fails with the unkeyed `JoinScreen`.

### WR-57: Pasting the app's own invite message into the code field gives a format error

**Files modified:** `packages/core/src/invite.ts`, `packages/core/test/invite.test.ts`, `apps/desktop/src/routes/JoinScreen.test.tsx`
**Commit:** ae2a6c6
**Applied fix:**
- The fix is in core `extractInviteCode`, as the caller asked. The link segment now ends at the first character a code cannot have (letters, digits and hyphen are kept). It is then normalized, and when it starts with a valid 6-symbol code, only the code is kept.
- A short or invalid segment is returned as is, so the format error still shows.
- Core tests:
  - the app's whole message;
  - a link followed by `)`, `.` or `>`, or by text;
  - short and invalid segments.
- JoinScreen test: pasting `strings.invite.message(...)` fills `K7M-3QX`, shows no format error, and asks the server for the preview.

### WR-58: No request timeout, so a hung request leaves the app on a blank screen

**Files modified:** `apps/desktop/src/services/api.ts`, `apps/desktop/src/services/api.test.ts` (new), `apps/desktop/src/routes/StartGate.tsx`, `apps/desktop/src/routes/StartGate.test.tsx`, `apps/desktop/src/strings.ts`
**Commit:** 6efdc40
**Applied fix:**
- `apiFetch` aborts after `REQUEST_TIMEOUT_MS` (15 s) with an `AbortController` and a timer, which also covers reading the body. An abort becomes `ApiError("network")`.
  - I used `AbortController` instead of `AbortSignal.timeout`, so older WebViews (the macOS/Linux build target is safari13) keep working.
- `StartGate` renders a `role="status"` "Conectando…" with a spinner (`strings.start.connecting`) instead of `null`.
- Tests (fake timers):
  - a hung request rejects with `network` at 15 s;
  - a request that answers in time leaves no pending timer;
  - StartGate shows "Conectando…" while `getMe` hangs.

## Skipped Issues

None.

## For the next deploy (not done here)

- **No binding change:** `wrangler.jsonc` is untouched. The new limits reuse `PUBLIC_LIMITER`, with a `ws:<ip>` key (30 upgrades/min per IP), and `MESSAGE_LIMITER`, with a `write:<deviceId>` key (60 writes/min per device). A group playing on one home network shares the 30 upgrades/min, which is enough for normal reconnects but worth watching.
- **CR-01 on existing rooms:** rooms already created in production have `_meta`, so they migrate as before.
  - Junk objects that unknown ids created before this deploy still exist. They have a schema but no `table_meta`, so they answer `table_not_found`, and they cannot be listed for cleanup.
  - The `sqlite_master` check ran only in local workerd tests. Run `npm run smoke:prod` after the deploy: create a table, open it, join and send a message.
- **WR-03:** bodies over 64 KiB now get 400. No client sends anything near that.
- **WR-05:** `wrangler tail` now shows one `{"at":"onError",...}` line per 500.
- **Client fixes** (CR-51, CR-52, WR-51 to WR-58) reach the web version on the next `npm run deploy` (it rebuilds `apps/desktop/dist`). The **installed app** keeps the old client until a new installer is built and handed out; no Tauri build was run.
- **WR-58:** a server answer slower than 15 s now shows the network error instead of waiting.

---

_Fixed: 2026-12-17T11:20:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
