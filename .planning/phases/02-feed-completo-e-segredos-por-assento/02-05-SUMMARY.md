---
phase: 02-feed-completo-e-segredos-por-assento
plan: 05
subsystem: realtime
tags: [catch-up, reconnect, sync-cursor, websocket, durable-objects, redux-toolkit, partysocket, zod]

requires:
  - phase: 02-02
    provides: "FeedState, applySnapshot, applyChapters, receiveEvents, readVisible, lists ordered by revision"
  - phase: 02-04
    provides: "READ_PATHS and the leak matrix, postWhisper"
provides:
  - "GET /api/tables/:tableId/events?after=<seq> and TableRoom.catchUp (200 rows looked at per request)"
  - "Core: catchUpPageSchema, seqQuerySchema, catchUpStep, applyCatchUp, advanceCursor, beginReload, CATCH_UP_PAGE, CATCH_UP_MAX_EVENTS, CATCH_UP_RETRY_MS"
  - "Desktop services/sync.ts: startSync (one sync per socket opening) and isFinalRefusal"
  - "Desktop tableSlice: catchUpApplied, syncAdvanced, feedReloadStarted, tableRefused, feedOpening"
  - "TableRoom.webSocketMessage: any frame but 'ping' closes the socket with 1008 (IN-03)"
  - "Server test helpers: getEvents, catchUpAll, insertEvents, numbered; desktop fixture makeCatchUpPage"
affects: [02-06, 02-07, 02-08, 02-10, 02-11, 02-12, 02-15, 02-16]

actuals:
  tokens: 27115
  tasks: 2
  commits: 3

tech-stack:
  added: []
  patterns:
    - "The sync cursor is born with a snapshot and moves by scannedThrough, or by live frames once the sync is live"
    - "One sync per socket opening; stop() is final and is checked after every await"
    - "Whatever is missing (first opening, reload, session with nothing loaded) is read by the sync, with one retry rule"
    - "A list that was loaded again goes to its end through `opening` in useFeedScroll, never by remounting"

key-files:
  created:
    - apps/desktop/src/services/sync.ts
    - apps/desktop/src/services/sync.test.ts
    - apps/server/test/catchup.test.ts
    - apps/server/test/socket-inbound.test.ts
  modified:
    - packages/core/src/{sync,limits}.ts
    - packages/core/test/sync.test.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/src/http/{ratelimit,routes/tables}.ts
    - apps/server/test/{helpers,tables.test,unknown-table.test}.ts
    - apps/desktop/src/services/{api,socket,socket.test}.ts
    - apps/desktop/src/store/{tableSlice,tableSlice.test}.ts
    - apps/desktop/src/routes/{TableScreen,TableScreen.test}.tsx
    - apps/desktop/src/features/feed/{useFeedScroll.ts,FeedList.tsx,FeedList.test.tsx}
    - apps/desktop/src/features/conversation/ConversationPanel.tsx
    - apps/desktop/src/features/connection/ConnectionBanner.test.tsx
    - apps/desktop/src/test/fixtures.ts

key-decisions:
  - "applyCatchUp skips events up to the cursor: a snapshot applied while the page was on its way already covers them, and adding them would hide a gap before its window"
  - "A page that moves nothing makes the client reload, so no server answer can make it loop"
  - "A session on screen with nothing loaded is read by the sync too, so it gets the same 3 s retry"
  - "During a reload the old feed stays on screen; when the snapshot arrives both lists go to the end, and the Conversa composer keeps its focus"
  - "The seat list's revision is forgotten in a reload, together with the chapter revision"

patterns-established:
  - "An event kind added later needs nothing new to be recovered: the catch-up returns every visible type, like the live frames"
  - "A code that ends the connection is added to FINAL_REFUSALS in services/sync.ts"

requirements-completed: []

coverage:
  - id: D1
    description: "After a drop or a server restart, a player gets every visible event missed, in order and once, across pages"
    requirement: "FEED-08"
    verification:
      - kind: integration
        ref: "apps/server/test/catchup.test.ts#gives back exactly what a dropped player missed, in order and once"
        status: pass
      - kind: integration
        ref: "apps/server/test/catchup.test.ts#gives back the same after a restart that closed every socket"
        status: pass
    human_judgment: false
  - id: D2
    description: "A run of hidden events never makes the client loop, and the catch-up leaks no whisper"
    requirement: "ACCS-06"
    verification:
      - kind: integration
        ref: "apps/server/test/catchup.test.ts#passes over 250 events hidden from the reader in two requests"
        status: pass
      - kind: integration
        ref: "apps/server/test/leak.test.ts#whisper leak matrix (ACCS-06, Phase 2 D-26)"
        status: pass
    human_judgment: false
  - id: D3
    description: "'Conectado de novo.' shows only after everything missed is on screen; a failed page is asked again after 3 s from the same cursor"
    requirement: "FEED-08"
    verification:
      - kind: unit
        ref: "apps/desktop/src/services/socket.test.ts#a drop and what was missed (FEED-08, Phase 2 D-27)"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/connection/ConnectionBanner.test.tsx"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check: stop and start `wrangler dev` with the player's window open and narrate before it reconnects"
  - id: D4
    description: "A stopped sync writes nothing, also when the same socket object reopens"
    requirement: "FEED-08"
    verification:
      - kind: unit
        ref: "apps/desktop/src/services/socket.test.ts#the same socket reopened: the first loop's page writes nothing and one loop runs"
        status: pass
    human_judgment: false
  - id: D5
    description: "With more than 1,000 events missing (or a cursor the table never reached, or another seat) the app reloads the table"
    requirement: "FEED-08"
    verification:
      - kind: unit
        ref: "packages/core/test/sync.test.ts"
        status: pass
      - kind: unit
        ref: "apps/desktop/src/services/sync.test.ts#reload instead of catching up (Phase 2 D-33)"
        status: pass
    human_judgment: false
  - id: D6
    description: "A device the table refuses stops asking for tickets and sees 'Mesa não encontrada'"
    verification:
      - kind: unit
        ref: "apps/desktop/src/services/socket.test.ts#the table refused this device (T-02-05-04)"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/routes/TableScreen.test.tsx#TableScreen after a drop (FEED-08, Phase 2 D-33)"
        status: pass
    human_judgment: false
  - id: D7
    description: "A frame other than 'ping' closes the socket with 1008; 'ping' is answered without waking the room"
    verification:
      - kind: integration
        ref: "apps/server/test/socket-inbound.test.ts"
        status: pass
    human_judgment: false

duration: 15min
completed: 2026-12-22
status: complete
---

# Phase 2 Plan 05: Nada se perde quando a conexão cai Summary

**After a drop the app reads the events after its cursor from `GET /events?after=`, 200 rows at a time, and says "Conectado de novo." only when all of them are on screen; absences over 1,000 events reload the table, a refused device stops, and the room closes any socket that sends more than "ping".**

## Performance

- **Duration:** 15 min (to the last task commit)
- **Completed:** 2026-12-22
- **Tasks:** 2
- **Files:** 26 changed
- **Tests:** 808 passing in 70 files (710 in 67 before the plan)

## Accomplishments

- `TableRoom.catchUp` reads through `readVisible`, which can now count rows looked at instead of visible rows. The answer carries `scannedThrough`, `headSeq` and both lists with their revisions.
- `services/sync.ts` owns what happens after a socket opens: snapshot, catch-up pages, reload and retries. The `catch` that ignored a failed snapshot is gone.
- A frame that arrives while the catch-up runs shows at once and does not move the cursor, so a second drop at that moment loses nothing.
- `webSocketMessage` closes the socket with 1008 (IN-03).

## Task Commits

1. **Task 1 (tracer): recover what was missed** - `422f508` (feat)
2. **Task 2 RED: inbound frames, refused devices, long absences** - `a137f0c` (test)
3. **Task 2 GREEN** - `465901a` (feat)

In Task 1 the core tests were written and run first (35 failing), then committed with the code.

## Assumption A1 is closed

`socket-inbound.test.ts` evicts the room, gets three pongs, and then checks that there is still no running instance to evict. So "ping" is answered without waking the room and never reaches `webSocketMessage`.

## Mutation check

Each change was made in the source, run against the related tests, and reverted.

| Mutation | Result |
|---|---|
| Apply a page after `stop()` | Fails (4 tests) |
| Say the connection is open before the sync ends | Fails (2) |
| Live frames move the cursor before the sync ends | Fails (2) |
| Do not stop the sync on "close" | Fails (1) |
| Ignore another `mySeatId` | Fails (1) |
| Do not read a session with nothing loaded | Fails (1) |
| Catch-up returns every row looked at | Fails (11, leak matrix included) |
| Cursor moves to the last visible seq | Fails (1) |
| `applyCatchUp` keeps events up to the cursor | Fails (1) |
| 1,000 missing events reload | Fails (1) |
| Refusal retried, ignored by the ticket, or without closing the socket | Fails (4, 3, 4) |
| Close code 1003 | Fails (6) |
| Scroll kept after a reload | Fails (1) |
| Place events before the chapter list in `applyCatchUp` | Passes: events of an unknown session wait in `pending`, so both orders end the same here |

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing functionality] A reload keeps the feed on screen and then goes to the end**
- **Found during:** Task 2
- **Issue:** The plan keeps the old windows on screen until the snapshot arrives, but `TableScreen` showed the skeleton whenever the cursor was null. D-33 also asks to go to the end, and a reader who had scrolled up would have stayed there in the Conversa.
- **Fix:** `TableScreen` looks at the windows instead of the cursor. `feedOpening` in the slice counts loads from nothing, and `useFeedScroll` goes to the end when it changes.
- **Files:** `TableScreen.tsx`, `useFeedScroll.ts`, `FeedList.tsx`, `ConversationPanel.tsx` and tests (not in the plan's list)
- **Commit:** 465901a

**2. [Rule 1 - Bug avoided] Events up to the cursor are skipped in `applyCatchUp`**
- **Found during:** Task 1
- **Issue:** The snapshot of `openTable` can land while a page is on its way. Adding that page's older events before the new window would hide a gap.
- **Fix:** Only events above the cursor are placed. With no cursor (a reload is waiting) the page changes nothing.
- **Commit:** 422f508

**3. [Rule 2 - Missing functionality] The seat revision is reset in a reload**
- **Found during:** Task 1
- **Issue:** The plan resets only the chapter revision. With a cursor above `headSeq` the seat list could also have a lower revision, and the old names would stay forever.
- **Fix:** `feedReloadStarted` also clears `seatsRevision`; the seats stay on screen until the snapshot.
- **Commit:** 422f508

**4. [Interface] `startSync` has a fourth argument, `onRefused(code)`**
- **Found during:** Task 2
- **Reason:** The sync finds the refusal, but only `socket.ts` can close the socket.
- **Commit:** 465901a

**5. [Behavior] A failed read of a session with nothing loaded is retried after 3 s**
- **Found during:** Task 1
- **Reason:** Before, it waited for the next push. It is now part of the sync, which removed the separate read and its counter from `socket.ts`. The old test for it was changed.
- **Commit:** 422f508

**6. [Rule 3 - Blocking] Other files outside the plan's list**
- `insertEvents` and `numbered` moved from `tables.test.ts` to `helpers.ts`, to be shared with `catchup.test.ts`. `fixtures.ts` got `makeCatchUpPage`. In `ratelimit.ts` only a comment changed.
- **Commit:** 422f508

## TDD Gate Compliance

Task 2: RED `a137f0c` (19 failing tests), GREEN `465901a`. The reload tests in `sync.test.ts` and the "ping" test already passed in RED, because Task 1 and Phase 1 had built what they check. They stay as regression tests.

## Tracer gate

After `422f508` the `<verify>` of Task 1 had passed in full. As in 02-01 to 02-04, the `<human-check>` goes to the end-of-phase UAT (`human_verify_mode: end-of-phase`).

## Not verified

- **Human-check of Task 1, pending for the author:** with the player's window open, stop `wrangler dev`, start it again and narrate from the GM's window before the player's reconnects. The player must end with every message once, and "Conectado de novo." after them.
- The client was tested with a fake socket and fake answers, and the server with real Durable Objects. No test joins the two through a real drop. The real partysocket is used in one test, for the refusal.
- The truth about an edit missed during a drop cannot be checked yet: edits arrive in later plans, and the full check is in 02-11 and 02-16.

## Known Limits

- An app built before this plan does not know the route's answer, but it keeps working with the new server: it still reads the snapshot. A new app needs the new server.
- "1,000 events" counts hidden events too, so a person can reload after fewer than 1,000 visible messages.

## Known Stubs

None.

## Issues Encountered

None that changed the plan.

## User Setup Required

None.

## Next Phase Readiness

- FEED-08 stays Pending until 02-11 and ACCS-06 until 02-15.
- 02-06 and 02-10 extend `catchup.test.ts` with their events; the path itself needs no change to return them.
- 02-15 adds the seat-moved code to `FINAL_REFUSALS`.
- Nothing was pushed or deployed, and no dependency was added.

## Self-Check: PASSED

- Created files exist: sync.ts, sync.test.ts, catchup.test.ts, socket-inbound.test.ts.
- Commits 422f508, a137f0c and 465901a are on master.
- Typecheck, lint, `npx vitest run` (808), `npm run build` and `npm run smoke:local` passed on the code of the last commit.
