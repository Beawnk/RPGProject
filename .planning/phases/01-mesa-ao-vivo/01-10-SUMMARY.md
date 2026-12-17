---
phase: 01-mesa-ao-vivo
plan: 10
subsystem: presence-connection
tags: [durable-objects, websocket-hibernation, presence, react, redux-toolkit, accs-07, feed-07, pt-br]
status: complete

requires:
  - "01-06: TableRoom fetch/acceptWebSocket with SocketAttachment { seatId, connectedAt }, broadcast, socket.ts connectTable (partysocket), serverMessageSchema with the presence variant"
  - "01-07: FeedList, MessageItem avatar style, initials"
  - "01-09: TableScreen open-error states (openErrorKind), TableScreen.test fetch mocking"
provides:
  - "core: PING_INTERVAL_MS, PONG_TIMEOUT_MS, PRESENCE_STALE_MS, RECONNECT_FAILED_AFTER_MS, RECONNECTED_NOTICE_MS; SocketInfo, Presence, computePresence(sockets, now, staleMs)"
  - "server: TableRoom auto-response ping/pong, private refreshPresence(now, leaving?, always?), alarm() stale-socket sweep rescheduled only while sockets exist; message { v:1, type:'presence', online } on accept/close/error"
  - "server tests: helpers.ts now exports ticketFor, getTicket, upgrade, connect (Client { ws, messages, texts }), waitFor, sleep (ws.test.ts and me.test.ts use them)"
  - "client: tableSlice.online + presenceChanged; socket.ts heartbeat (ping 25 s, reconnect without pong in 10 s), reconnectNow(), error events count as drops"
  - "client: connectionSlice { status, lostAt, reconnectedAt } + connectionOpened/connectionLost/retryRequested; features/connection/banner.ts bannerState + nextBannerChangeAt; ConnectionBanner"
  - "client: features/participants/order.ts groupSeats + countOnline; ParticipantRow; ParticipantsPanel (titleAs prop for SheetTitle)"
  - "client: TableScreen 280px sidebar from lg, Participantes header button + right Sheet below lg, icon-only header buttons with Tooltip below sm, opening skeletons, composer shown while opening"
affects: [01-11]

actuals:
  tokens: 17000     # chars/4 over the added lines of the realized diff (~58k chars) + this SUMMARY
  tasks: 2
  commits: 4        # 1ddf123, 9c23265, 9d77f26 + final docs commit

tech-stack:
  added: []
  patterns:
    - "Presence is derived, never stored: computePresence over getWebSockets() attachments + getWebSocketAutoResponseTimestamp, broadcast on every accept/close; the closing socket is passed in explicitly because its readyState may still read OPEN inside webSocketClose"
    - "A DO alarm is the only timer in the room: set on accept when none is scheduled, rescheduled from alarm() only while sockets remain"
    - "Time-dependent UI state is a pure function of (state, now) plus a 'next change at' function; the component holds `now` and sets one setTimeout to the next mark (no interval)"
    - "Tests that hit Radix Tooltip need a ResizeObserver stub (added once in src/test/setup.ts)"

key-files:
  created:
    - packages/core/src/presence.ts
    - packages/core/test/presence.test.ts
    - apps/server/test/presence.test.ts
    - apps/desktop/src/features/participants/order.ts
    - apps/desktop/src/features/participants/order.test.ts
    - apps/desktop/src/features/participants/ParticipantRow.tsx
    - apps/desktop/src/features/participants/ParticipantsPanel.tsx
    - apps/desktop/src/features/participants/ParticipantsPanel.test.tsx
    - apps/desktop/src/features/connection/banner.ts
    - apps/desktop/src/features/connection/banner.test.ts
    - apps/desktop/src/features/connection/ConnectionBanner.tsx
    - apps/desktop/src/features/connection/ConnectionBanner.test.tsx
  modified:
    - packages/core/src/limits.ts
    - packages/core/src/index.ts
    - packages/core/src/protocol.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/test/helpers.ts
    - apps/server/test/ws.test.ts
    - apps/server/test/me.test.ts
    - apps/desktop/src/services/socket.ts
    - apps/desktop/src/store/tableSlice.ts
    - apps/desktop/src/store/connectionSlice.ts
    - apps/desktop/src/features/composer/Composer.tsx
    - apps/desktop/src/routes/TableScreen.tsx
    - apps/desktop/src/routes/TableScreen.test.tsx
    - apps/desktop/src/components/ui/sheet.tsx
    - apps/desktop/src/strings.ts
    - apps/desktop/src/strings.test.ts
    - apps/desktop/src/test/setup.ts

decisions:
  - "01-10: presence is computed from the room's sockets on every accept/close/error and by a DO alarm sweep (stale > 60 s without ping); nothing about presence touches SQL, events or logs"
  - "01-10: the 'failed' banner is derived from lostAt + 30 s (bannerState), not dispatched; 'Tentar agora' restarts the 30 s count (retryRequested) and forces ws.reconnect()"
  - "01-10: the composer renders while the table opens (no seat yet: no mode row, disabled box with 'Conectando…'); a drop never disables the box, only 'Enviar'"
  - "01-10: the Participantes header button's accessible name is 'Participantes, {n} online' (keeps the visible label and count inside the name)"

metrics:
  duration: 13min
  completed: 2026-12-16
---

# Phase 1 Plan 10: Quem está online e o que acontece quando a conexão cai Summary

**Presence straight from the room's hibernatable sockets (ping/pong auto-response, alarm sweep of stale sockets, nothing stored), a Discord-style participants list as a 280px sidebar or a Sheet, and the UI-SPEC connection band with an offline-safe composer and snapshot catch-up on every reconnection.**

## What was built

### Task 1 (tracer): who has the table open
- **core** `computePresence(sockets, now, staleMs)`: online = sorted unique seat ids of open sockets whose last ping (or connection time, if never pinged) is at most 60 s old; stale = indexes of open sockets past the limit. Five new limits in `limits.ts`.
- **TableRoom**: `setWebSocketAutoResponse(ping → pong)` in the constructor; `refreshPresence` builds `SocketInfo` from `deserializeAttachment()`, `readyState` and `getWebSocketAutoResponseTimestamp`, closes stale sockets (1001 "stale") and broadcasts `{ v:1, type:'presence', online }`. Called after accept, in `webSocketClose` and `webSocketError` (the leaving socket is excluded explicitly). `alarm()` sweeps and reschedules `now + PRESENCE_STALE_MS` only while sockets remain; the first accept sets it when none is scheduled. No `setInterval`/`setTimeout` in the file (grep count 0).
- **client**: `socket.ts` handles the plain `pong` before JSON parsing, pings every 25 s while open and calls `ws.reconnect()` without a pong in 10 s; `presence` → `presenceChanged`. `groupSeats` (GM apart; players online first, then `localeCompare(…, 'pt-BR', base)`), `ParticipantRow` (44px row, 32px avatar with initials, 8px dot: filled `bg-presence-online` / hollow `border-2 border-muted-foreground`, avatar `opacity-50` offline, name `text-muted-foreground` without opacity, " (você)", sr-only "{nome}, mestre|jogador, online|offline"), `ParticipantsPanel` ("Participantes", "{n} de {total} online", "Mestre", "Jogadores ({n})", empty copy, 3 row skeletons while opening). TableScreen renders it as a fixed 280px `bg-sidebar border-l` aside from 1024px that scrolls on its own.

### Task 2 (TDD): connection states, offline composer, narrow windows
- `connectionSlice` gained `lostAt` (first failure of a drop, kept across retries), `reconnectedAt` (only when reopening after a drop) and the actions `connectionOpened`, `connectionLost`, `retryRequested`.
- `bannerState` / `nextBannerChangeAt` (pure) drive `ConnectionBanner`: `bg-warning-surface text-warning-foreground` band with WifiOff + spinning Loader2 "Conexão perdida. Tentando reconectar…", after 30 s "Não foi possível reconectar. Verifique sua internet." + outline "Tentar agora" (`reconnectNow`), and Check (`text-presence-online`) "Conectado de novo." for 3 s. Fade and spin only under `motion-safe:`. One `setTimeout` to the next time mark re-renders it.
- `socket.ts`: `reconnectNow()`, `error` events count as drops (a failed ticket fetch never produces a socket, so partysocket only fires `error`), and the snapshot reload after every open is the catch-up (D-11).
- Composer: while opening (status `connecting` or seat unknown) the box is disabled with "Conectando…" and the mode row is hidden; while not open "Enviar" is disabled and the hint reads "Sem conexão. Seu texto fica guardado aqui."; the typed text stays.
- TableScreen: 3 feed skeletons (96px block + two 56px rows with avatar circle), the composer shown during opening, the band below the header, an outline "Participantes · {n} online" button (`lg:hidden`) opening a right-side Sheet with the panel (`SheetTitle` as its heading), and below 640px icon-only header buttons with `aria-label` and a Tooltip (Tooltip hidden from 640px). DOM order header → band → feed → composer → participants.

## Verification

- `npx vitest run --project core presence` (8), `--project server presence` (7 incl. "events row count unchanged" and no presence table), `--project desktop participants/order ParticipantsPanel` (13), `--project desktop ConnectionBanner banner Composer` (29) — all green.
- Full gate: `npm run check:pins` ok, `npm run typecheck` ok, `npm run lint` ok, `npx vitest run` **321 tests in 41 files** green (was 275 in 35).
- Acceptance greps: `setWebSocketAutoResponse` 1, `computePresence` 2, `setInterval|setTimeout` 0 in TableRoom.ts; `bg-warning-surface` in ConnectionBanner.tsx; `reconnectNow` in socket.ts.

## Manual checks pending

These `<human-check>` items were not run (autonomous plan; automated verify passed):
1. **Task 1:** GM in window A, player in window B (local `wrangler dev`): A shows the player online (green dot); closing B dims the player in A within a few seconds; the feed gains no online/offline lines.
2. **Task 2:** stop `wrangler dev` while a table is open → band "Conexão perdida…", typed text stays, "Enviar" disabled; after 30 s "Tentar agora"; start the server again → "Conectado de novo." for 3 s and messages sent meanwhile by the other window appear. Narrow the window below 1024px → "Participantes · N online" opens the side sheet; below 640px header buttons are icon-only with tooltips.
3. **Backstop (must_haves):** a 32-character display name without spaces stays on one line with ellipsis in the participants list (`truncate` is in place; visual check only).
4. **Overflow:** with 7 seats the list fits without scrolling from 600px window height.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] ws.test.ts asserted that another table's socket receives nothing**
- **Found during:** Task 1
- **Issue:** with presence, every socket gets its own table's presence on accept, so `otherSocket.messages` is no longer empty.
- **Fix:** the assertion now filters out presence messages; the new presence test asserts the other socket only ever sees its own seat (T-10-01).
- **Files modified:** apps/server/test/ws.test.ts
- **Commit:** 1ddf123

**2. [Rule 3 - Blocking] partysocket fires only `error` when the URL provider (ticket fetch) fails**
- **Found during:** Task 2 (reading partysocket's `_connect`/`_handleError`)
- **Issue:** with the server unreachable there is no socket, so no `close` event: the band would never appear.
- **Fix:** an `error` listener dispatches `connectionLost` too.
- **Files modified:** apps/desktop/src/services/socket.ts
- **Commit:** 9d77f26

**3. [Rule 3 - Blocking] jsdom has no ResizeObserver (Radix Tooltip/Popper)**
- **Found during:** Task 2 (TableScreen Sheet test crashed in the router error boundary)
- **Fix:** a no-op `ResizeObserver` stub in `src/test/setup.ts`.
- **Commit:** 9d77f26

**4. [Rule 2 - Missing] composer during opening**
- **Issue:** TableScreen rendered the composer only once the seat was known, so the UI-SPEC "Abrindo a mesa" state (disabled composer with "Conectando…") never showed; a GM would also have briefly seen the player mode toggles.
- **Fix:** Composer treats an unknown seat as opening (no mode row, disabled box), and TableScreen shows it whenever the table is not in an error state.
- **Commit:** 9d77f26

**5. Deferred items resolved:** `sheet.tsx` close label now `strings.common.close` ("Fechar"); `strings.test.ts` formatted. A new deferred item records that the 15 shadcn copies in `components/ui/` are not Prettier-formatted (a blanket `prettier --write` reformatted them during this plan; those changes were reverted, only `sheet.tsx`'s label fix kept).

**Other notes**
- Server WS test helpers (`connect`, `waitFor`, ticket/upgrade helpers) were merged into `test/helpers.ts`, as the orchestrator allowed; `Client` gained `texts` for non-JSON frames ("pong").
- The tracer feedback gate was run as an automated re-verify (not an interactive checkpoint), per the orchestrator's rule that human-checks in this autonomous plan are non-blocking.
- The Participantes button's accessible name is "Participantes, {n} online" instead of plain "Participantes" so the visible count is part of the name (label-in-name).

## TDD Gate Compliance

Task 2: RED `9c23265` (test, failing: modules missing) → GREEN `9d77f26` (feat). No refactor commit needed.

## Known Stubs

None. `connectionSlice` keeps the `failed` status in its type; `bannerState` maps it to "failed", but nothing dispatches it (the failed band is derived from `lostAt` + 30 s), which is intentional.

## Threat Flags

None. Presence adds no endpoint; it rides the existing ticket-authenticated socket (T-10-01), is never written anywhere (T-10-02, tested), and stale sockets are swept by the alarm (T-10-03).

## Self-Check: PASSED
