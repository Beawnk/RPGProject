---
phase: 01-mesa-ao-vivo
plan: 06
subsystem: feed-realtime
tags: [websocket, hibernation-api, durable-objects, partysocket, composer, rate-limit, react, redux, pt-br]
status: complete

requires:
  - "01-01: TableRoom events table (UNIQUE(seat_id, client_cmd_id)), runMigrations, core can/countChars/normalizeText/limits/newClientCmdId/randomBase64Url"
  - "01-03: platform.wsBase() (sameOriginWsBase in browser.ts; wss://<worker> in the installed app), Vite proxy ws: true"
  - "01-04: PUBLIC_LIMITER pattern, TableRoom.join, tableSlice eventsReceived/seatsUpdated/snapshotLoaded (mergeEvents by seq)"
provides:
  - "core messages.ts: messageTypeSchema, messageTextSchema, postMessageSchema, actionForMessageType, messageCounter, postedMessageSchema, wsTicketSchema"
  - "core protocol.ts: serverMessageSchema (v:1 events | seats | presence), ServerMessage"
  - "TableRoom: postMessage, issueTicket, fetch (ticket → acceptWebSocket), private broadcast, webSocketClose, webSocketError; join broadcasts member.joined + seats"
  - "SQL table ws_tickets (TableRoom migration v3)"
  - "POST /api/tables/:tableId/messages (Bearer, MESSAGE_LIMITER) → 201 { event }"
  - "POST /api/tables/:tableId/ws-ticket (Bearer) → 200 { ticket } | 404 not_member"
  - "GET /api/tables/:tableId/ws?t=TICKET (public in the /api gate; 426 without Upgrade; 401 ticket_invalid)"
  - "limitByDevice middleware + MESSAGE_LIMITER binding (60/60 s per device)"
  - "client: api.postMessage, api.wsTicket, services/socket.ts connectTable, connectionSlice, composerSlice, FeedItem, MessageItem (minimal), Composer (full UI-SPEC contract)"
affects: [01-07, 01-08, 01-09, 01-10, 01-11]

actuals:
  tokens: 20000     # chars/4 over the realized diff (~69.9k chars) + this SUMMARY
  tasks: 2
  commits: 4        # 300e539, 7e984c9, 84923f4 + final docs commit

tech-stack:
  added: []
  patterns:
    - "Room methods return Result; the room writes the row and only then broadcasts (insert → broadcast), so nobody sees an event the table does not have"
    - "WebSocket auth: Bearer-protected ticket endpoint, single-use 32-byte ticket in SQL (60 s), consumed in one transactionSync inside TableRoom.fetch; the /ws path is public in the /api gate"
    - "Socket service outside React: partysocket ReconnectingWebSocket with an async URL provider (fresh ticket per attempt), maxEnqueuedMessages 0, socket first then snapshot on every open"
    - "Server pushes are parsed with serverMessageSchema.safeParse; anything invalid is dropped"
    - "Composer keeps a pending clientCmdId in a ref: reused by 'Tentar de novo', dropped when the text or the mode changes, replaced after success"
    - "Real WebSockets in workerd tests: exports.default.fetch(url, { headers: { Upgrade: 'websocket' } }) → response.webSocket.accept() (A8 holds)"

key-files:
  created:
    - packages/core/src/messages.ts
    - packages/core/src/protocol.ts
    - packages/core/test/messages.test.ts
    - packages/core/test/protocol.test.ts
    - apps/server/test/ws.test.ts
    - apps/server/test/messages.test.ts
    - apps/desktop/src/services/socket.ts
    - apps/desktop/src/store/connectionSlice.ts
    - apps/desktop/src/store/composerSlice.ts
    - apps/desktop/src/features/feed/FeedItem.tsx
    - apps/desktop/src/features/feed/MessageItem.tsx
    - apps/desktop/src/features/feed/FeedItem.test.tsx
    - apps/desktop/src/features/composer/Composer.tsx
    - apps/desktop/src/features/composer/Composer.test.tsx
  modified:
    - packages/core/src/index.ts
    - apps/server/src/rooms/migrations.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/src/http/routes/tables.ts
    - apps/server/src/http/ratelimit.ts
    - apps/server/src/index.ts
    - apps/server/wrangler.jsonc
    - apps/server/worker-configuration.d.ts
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/store/store.ts
    - apps/desktop/src/routes/TableScreen.tsx
    - apps/desktop/src/strings.ts

key-decisions:
  - "A8 holds: WebSockets open inside @cloudflare/vitest-plugin tests (exports.default.fetch + Upgrade header + response.webSocket.accept()); no fallback needed, plans 01-08 and 01-10 can test live fan-out the same way"
  - "GET /api/tables/:id/ws is added to the isPublic list in src/index.ts (browsers cannot send a Bearer header on a WebSocket); the room's ticket check is the gate"
  - "The CORS middleware does not break the 101 answer: the upgrade works with Origin http://tauri.localhost (tested)"
  - "A ticket is deleted in the same transaction that reads it, even when expired or unknown (single use, no oracle)"
  - "The composer drops the pending clientCmdId when the text or the mode changes, so an edited text is a new command (reusing the id would return the old event and lose the edit)"
  - "Composer textarea is disabled while the connection is 'connecting' (placeholder 'Conectando…', UI-SPEC 'Abrindo a mesa'); in 'reconnecting'/'failed' it stays editable and the hint reads 'Sem conexão. Seu texto fica guardado aqui.'"
  - "The 'Tipo de mensagem' ToggleGroup renders as role radiogroup with radio items (Radix single type)"

requirements-completed: [FEED-01, FEED-02, FEED-07]

duration: 11min
completed: 2026-12-17
---

# Phase 1 Plan 06: Narração e ações ao vivo Summary

**GM narration and player action/speech travel live between seats: role-checked, idempotent, 8,000-code-point messages over HTTP, fanned out after the insert through Hibernation-API WebSockets opened with single-use tickets, plus the full UI-SPEC composer.**

## Performance

- **Duration:** about 11 min
- **Started:** 2026-12-17T01:51:05Z
- **Completed:** 2026-12-17T02:02Z
- **Tasks:** 2 (tracer + TDD)
- **Files:** 26 (14 created, 12 modified)

## Accomplishments

- `TableRoom.postMessage` parses with `postMessageSchema`, resolves the seat from the authenticated device, checks `can(seat, actionForMessageType(type))`, returns the stored event for a repeated `clientCmdId`, inserts with `RETURNING`, then broadcasts `{ v: 1, type: 'events' }`.
- WebSocket path: `ws_tickets` (migration v3), `issueTicket` (32 random bytes, 60 s, expired tickets pruned on each issue), `fetch` consumes the ticket and calls `ctx.acceptWebSocket(server, [seatId])` with a `{ seatId, connectedAt }` attachment. No timers in the object.
- `join` now broadcasts the `member.joined` event and the updated seat list to sockets already open.
- Client `connectTable` (partysocket) fetches a fresh ticket per attempt, reloads the snapshot after every open and validates every push with `serverMessageSchema`. `TableScreen` starts it in an effect and stops it on unmount.
- Composer: `Ação`/`Fala` ToggleGroup remembered per table (composerSlice, not persisted) or the fixed GM `Narração` label, Enter/Shift+Enter/IME, core `messageCounter` thresholds, `Enviando…` with a read-only box, failure line with `Tentar de novo` reusing the same `clientCmdId`, disabled when empty, over the limit or offline.
- `MESSAGE_LIMITER` (60/60 s per device) on `POST /messages`.

## Task Commits

1. **Task 1 (tracer): GM narration live over the table WebSocket**: `300e539` (feat)
2. **Task 2 RED: failing tests for the rate limit and the full composer**: `7e984c9` (test)
3. **Task 2 GREEN: player action/speech and the full composer**: `84923f4` (feat)

## Verification

- `npx vitest run --project core messages protocol`: 14 passed
- `npx vitest run --project server ws`: 9 passed (real sockets, A8 holds)
- `npx vitest run --project server messages`: 8 passed
- `npx vitest run --project desktop FeedItem`: 4 passed; `Composer`: 14 passed
- Full gate: `npm run check:pins` ok, `npm run typecheck` clean, `npm run lint` clean, `npx vitest run` **199 tests in 25 files** green (was 150 in 19)
- Acceptance greps: `acceptWebSocket` 1, `getWebSockets` 1, `setInterval|setTimeout` in TableRoom 0, `maxEnqueuedMessages: 0` 1, `serverMessageSchema` in socket.ts 2, `"MESSAGE_LIMITER"` 1, `messageCounter` in Composer 2

## Manual checks pending

- Task 1 `<human-check>` (tracer feedback gate, not blocking per orchestrator rules): locally, GM in window A and the player in a private window B on the same table; the GM types a narration and clicks "Enviar" → it appears in B within about a second without reloading. Also worth checking in the same session: the player sends an action and a speech and the GM sees both live.

## Decisions Made

See `key-decisions` in the frontmatter. The most relevant one for later plans: A8 holds, so presence (01-10) and other fan-out tests can open real sockets in workerd.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `/ws` route added to the public list of the /api gate**
- **Found during:** Task 1
- **Issue:** every `/api/*` request needs a Bearer token (gate in `apps/server/src/index.ts`), but a browser cannot send headers on a WebSocket, so the upgrade would always get 401 `unauthorized`.
- **Fix:** `GET /api/tables/:id/ws` added to `isPublic`; `TableRoom.fetch` checks the one-time ticket instead.
- **Files modified:** apps/server/src/index.ts (not in `files_modified`)
- **Commit:** 300e539

**2. [Rule 3 - Blocking] Response schemas for the two new endpoints live in core messages.ts**
- **Found during:** Task 1
- **Issue:** `apiFetch` parses every success body with a schema; the plan named the endpoints but no schema for `{ event }` and `{ ticket }`.
- **Fix:** `postedMessageSchema` and `wsTicketSchema` added next to `postMessageSchema`.
- **Commit:** 300e539

**3. [Test fix] Composer test expected role `group` for the ToggleGroup**
- **Found during:** Task 2 GREEN
- **Issue:** Radix renders a single-choice ToggleGroup as `radiogroup` with `radio` items; the RED test asked for `group`.
- **Fix:** the test queries `radiogroup` (the more accurate role; the component was right).
- **Commit:** 84923f4

**Extra (not a deviation of behavior):** ws.test.ts also checks the upgrade with `Origin: http://tauri.localhost` (the CORS middleware runs on the 101 answer) and the ticket format/TTL.

## TDD Gate Compliance

- RED `7e984c9` → GREEN `84923f4`: sequence present.
- In RED, only the 429 case of the server suite failed: role matrix, 8,000/8,001, whitespace, CRLF, idempotency and not_member were already implemented by the tracer (Task 1, as the plan's Task 1 action requires `postMessage` with all of them). The composer suite failed 13 of 14 (the IME case passed trivially since the tracer composer had no Enter handling).

## Known Stubs

| File | Line | Reason |
|------|------|--------|
| apps/desktop/src/features/feed/MessageItem.tsx | whole component | Minimal rendering (name · label + pre-wrap text); plan 01-07 applies the full UI-SPEC feed anatomy (avatars, icons, time, speech bubble, day dividers, scrolling). Intentional per this plan's objective |
| apps/desktop/src/store/connectionSlice.ts | `failed` status | Declared but never dispatched yet; plan 01-10 owns the connection banner and the 30 s "Não foi possível reconectar" state |

Neither blocks this plan's goal (messages travel live and are readable).

## Threat Flags

None beyond the plan's threat model: the new public route (`GET /api/tables/:id/ws`) is T-06-02/T-06-03, mitigated by the single-use 60 s ticket and tested.

## Issues Encountered

None.

## Next Phase Readiness

- 01-07 can restyle `MessageItem`/`FeedItem` without touching data flow.
- 01-08/01-10 can reuse `connect()`/`waitFor()` from `apps/server/test/ws.test.ts` for presence tests; `serverMessageSchema` already has `presence`.

## Self-Check: PASSED
