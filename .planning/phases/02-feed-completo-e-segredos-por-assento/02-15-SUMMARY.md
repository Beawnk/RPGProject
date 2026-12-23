---
phase: 02-feed-completo-e-segredos-por-assento
plan: 15
subsystem: ui
tags: [recovery-code, websocket, partysocket, http-cache, redux, durable-objects, pt-BR, react]

requires:
  - phase: 02-13
    provides: "SEAT_MOVED_CLOSE (4001), 410 seat_moved on every call of the old device, memberships.moved_at"
  - phase: 02-05
    provides: "tableRefused, isFinalRefusal, services/sync.ts"
  - phase: 01-08
    provides: "StartGate, TablesScreen and the fromStart / lastTableGone navigation states"
provides:
  - "openErrorKind 'seatMoved' and SeatMoved, the state of the old device in S5"
  - "GET /api/me/tables answers { tables, moved }; tablesSlice keeps moved"
  - "Navigation notice { notice: 'seatMoved', tableId } in S4"
  - "TableState.refused and reportRefusal: one end for a refusal, whoever hears it first"
  - "Cache-Control: no-store on every /api answer"
  - "README section 'Aviso para quem mestra' (D-32)"
affects: [02-16, "Phase 3 (install guide)", "Phase 3.1"]

actuals:
  tokens: 19337
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "A request of the open table that fails goes through reportRefusal (tableSlice), so a final refusal ends the table the same way as on the socket"
    - "isCurrent (tableSlice) is false for a refused table, so a late answer read with the lost seat brings nothing back"

key-files:
  created:
    - apps/desktop/src/features/recovery/SeatMoved.tsx
    - apps/desktop/src/routes/openErrorKind.test.ts
    - apps/desktop/src/lib/sameTableId.ts
    - apps/server/test/cache.test.ts
  modified:
    - packages/core/src/commands.ts
    - apps/server/src/rooms/Directory.ts
    - apps/server/src/http/app.ts
    - apps/desktop/src/services/socket.ts
    - apps/desktop/src/services/sync.ts
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/store/tableSlice.ts
    - apps/desktop/src/store/composerSlice.ts
    - apps/desktop/src/store/tablesSlice.ts
    - apps/desktop/src/routes/TableScreen.tsx
    - apps/desktop/src/routes/TablesScreen.tsx
    - apps/desktop/src/routes/StartGate.tsx
    - apps/desktop/src/strings.ts
    - README.md

key-decisions:
  - "Every /api answer carries Cache-Control: no-store: Chromium keeps a 410 for good otherwise, and a device that joined again went on reading the old seat_moved"
  - "tableRefused empties the table from the store except its name, and nothing of that table is taken again until it is opened again"
  - "A table reopened at the start whose seat moves while it is in use is explained in S5; only one that never opened goes to 'Minhas mesas' with the notice"
  - "isFinalRefusal moved from services/sync.ts to services/api.ts, because the store needs it too"

patterns-established:
  - "What the browser does with an HTTP answer is only seen in a browser: a new refusal status is checked there, not only in Vitest"

requirements-completed: []

coverage:
  - id: D1
    description: "The old device stops at once by the close code, the ticket or a read, with no other ticket and no lost connection"
    requirement: "ACCS-05"
    verification:
      - kind: unit
        ref: "apps/desktop/src/services/socket.test.ts#the seat went to another device (Phase 2 D-22, T-02-15-01)"
        status: pass
      - kind: integration
        ref: "apps/server/test/recovery.test.ts#the old device loses the seat at once: its sockets close with 4001 and its ticket opens nothing"
        status: pass
    human_judgment: false
  - id: D2
    description: "S5 shows 'Seu lugar foi para outro aparelho' in place of the feed and of all around it, also after a refused post or edit, and the device token stays"
    requirement: "ACCS-05"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/routes/TableScreen.test.tsx#TableScreen on the old device after a recovery (ACCS-05, Phase 2 D-22)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Nothing of the lost seat stays in the store: feed, seats, drafts, recipients, open edit and next-session mark"
    requirement: "ACCS-05"
    verification:
      - kind: unit
        ref: "apps/desktop/src/store/composerSlice.test.ts#composerSlice when the table refuses this device (Phase 2 D-22, T-02-15-02)"
        status: pass
      - kind: unit
        ref: "apps/desktop/src/store/tableSlice.test.ts#an answer read with the lost seat and late on its way brings nothing back"
        status: pass
    human_judgment: false
  - id: D4
    description: "The start leaves a moved table for 'Minhas mesas' with its name in the notice, or for the welcome screen when it was the only one"
    requirement: "ACCS-05"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/routes/TableScreen.test.tsx#the whole start of the app"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/routes/TablesScreen.test.tsx#TablesScreen after a seat went to another device (ACCS-05, Phase 2 D-22)"
        status: pass
    human_judgment: false
  - id: D5
    description: "GET /api/me/tables lists moved tables for the device that had the seat only, until it joins again"
    requirement: "ACCS-05"
    verification:
      - kind: integration
        ref: "apps/server/test/me.test.ts#a table whose seat went to another device is in 'moved', for the old device only (Phase 2 D-22, T-02-15-03)"
        status: pass
    human_judgment: false
  - id: D6
    description: "Joining again with the group's invite gives the old device a new seat and a table that opens"
    requirement: "ACCS-05"
    verification:
      - kind: integration
        ref: "apps/server/test/cache.test.ts#a refused read, and the same address after the device sits at the table again"
        status: pass
    human_judgment: false
  - id: D7
    description: "Another window of the device that recovered the seat comes back as the recovered seat and reloads the table"
    requirement: "ACCS-06"
    verification:
      - kind: integration
        ref: "apps/server/test/recovery.test.ts#another window of that device comes back as the recovered seat (1012, not 4001)"
        status: pass
      - kind: unit
        ref: "apps/desktop/src/services/socket.test.ts#any other close code is a drop: 1012 asks for a ticket and reloads as the recovered seat"
        status: pass
    human_judgment: false
  - id: D8
    description: "The README tells GMs to keep their device (D-32)"
    verification: []
    human_judgment: true
    rationale: "It is a text for people: whether a GM understands it is for the author to say"
  - id: D9
    description: "A person sees the old window change when somebody else redeems the code, and understands it"
    requirement: "ACCS-05"
    verification: []
    human_judgment: true
    rationale: "Plan's human-check of Task 1, deferred to 02-16 (human_verify_mode is end-of-phase)"

duration: 23min
completed: 2026-12-23
status: complete
---

# Phase 2 Plan 15: O aparelho antigo sabe o que aconteceu Summary

**The computer left behind says "Seu lugar foi para outro aparelho" within about 2 seconds of the move, stops asking for tickets, forgets everything of that seat, and still works for the person's other tables, including the same one after a new invite.**

## Performance

- **Duration:** about 23 min
- **Started:** 2026-12-23T17:37Z
- **Completed:** 2026-12-23T18:00Z
- **Tasks:** 2
- **Files:** 33 changed (958 insertions, 75 deletions)
- **Tests:** 1531 passing in 87 files (1492 in 85 before the plan)

## Accomplishments

- The close code 4001, a ticket answered with 410 and a read answered with 410 each end the connection alone. A post or an edit refused while the socket is down leads to the same state.
- S5 shows the state in place of the feed. The composer, rail, tabs, column, menu and connection band go away.
- `seat_moved` and `not_member` also clear drafts, recipients, the open edit and the next-session mark of that table.
- At the start, a moved table goes to "Minhas mesas" with "Seu lugar na mesa {mesa} foi para outro aparelho." and is not tried again.
- README has "Aviso para quem mestra" and the status of Phase 2.

## Task Commits

1. **Task 1 (tracer): the open table says that the seat moved** - `64ec79e` (feat)
2. **Task 2 RED: moved tables, the start and the S4 notice** - `ae24bdd` (test)
3. **Task 2 GREEN** - `8849c83` (feat)
4. **Bug found in the browser check: 410 kept by the browser's cache** - `f328e00` (fix)

## Note for the Phase 3 install guide

**The install guide must repeat the warning of D-32** (README, "Aviso para quem mestra"): whoever creates a table must keep that computer (or browser) and its data. The recovery code gives back players' seats only, and nobody can give the GM's place back before accounts exist (Phase 3.1). For the installed app, the guide should also say that clearing the app's data or the credential kept by Windows has the same effect.

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A device that joined again still read the old "seat_moved"**
- **Found during:** a check of the finished plan in a real browser, after Task 2
- **Issue:** the API sent no `Cache-Control`, and Chromium keeps a `410 Gone` for good. The snapshot of the old device came from the browser's cache in 1 ms, so after a new invite the table still said that the seat had moved. Vitest cannot see it: it has no HTTP cache.
- **Fix:** `Cache-Control: no-store` on every `/api` answer (the WebSocket upgrade is left alone). It also keeps whispers out of the browser's disk cache.
- **Files modified:** `apps/server/src/http/app.ts`, `apps/server/test/cache.test.ts`
- **Verification:** the test failed before the fix; in the browser script, joining again failed in 2 of 4 runs before it and in none of 3 after
- **Committed in:** `f328e00`

**2. [Rule 2 - Missing Critical] A late answer could bring the lost seat's messages back**
- **Found during:** Task 1
- **Issue:** clearing the store on a refusal is not enough: a snapshot read before the move and still on its way would fill it again, with the whispers (T-02-15-02).
- **Fix:** `TableState.refused`, checked by `isCurrent`, until the table is opened again
- **Files modified:** `apps/desktop/src/store/tableSlice.ts`
- **Verification:** `tableSlice.test.ts`; the test fails without the check
- **Committed in:** `64ec79e`

### Differences from the plan's text

- **A table reopened at the start and moved while in use** stays in S5 with the explanation. The plan's action sends every moved table that "came from the start" to S4, but that mark lasts as long as the table is open, and the truths ask for the state in place of the feed.
- **Files not in the list:** `services/api.ts` (`isFinalRefusal` moved there), `lib/sameTableId.ts`, `useMessageSender.ts`, `EditBox.tsx` and `AskNextSession.tsx` (one line each, for refused commands), `NameDialog.test.tsx` (fixture), `http/app.ts` and `cache.test.ts` (the fix above).
- **`openTable` runs before the paint** (`useLayoutEffect`), so whoever joins again does not see the old state for a frame.

**Total deviations:** 2 auto-fixed (1 bug, 1 missing critical). **Impact:** both were needed for truths of this plan. No dependency added.

## TDD Gate Compliance

- Task 2: RED `ae24bdd` (10 failing: 1 core, 3 server, 6 desktop), GREEN `8849c83`. The RED commit does not typecheck on its own, because `moved` was not in the type yet.
- Task 1 is a tracer without `tdd`: tests and code are in the same commit. Taking out the reconnect option, the close listener or the late-answer check makes tests fail.

## Tracer gate

The automated verification of Task 1 passed right before its commit. There was no stop: `human_verify_mode` is `end-of-phase`.

## Checked in a browser by a script

Headless Edge, the built web version and a local Worker, on this machine. No person watched it:

- The open table changed to the new state 1.9 to 2.0 s after the code was redeemed, with no band and no request from the app in the next 15 s.
- By link the table's name shows; from the start the notice shows in "Minhas mesas"; after a new invite the table opens.
- This confirms Assumption A2 for Chromium against the local server.

## Not verified (pending for 02-16)

- **Task 1 (human-check):** with Ana's table open in window A, redeem her code in a private window; window A changes to "Seu lugar foi para outro aparelho" without any band.
- The installed app (WebView2) and the published Worker. Only the local server was used.
- Nobody listened with a screen reader (the state is a `role="alert"`).

## Known Limits

- **The change takes about 2 s, not an instant.** The close frame leaves the server in about 15 ms, but the local server keeps the TCP connection open, and the browser waits about 2 s before it reports the close. Nothing new arrives in that time. The published Worker may be faster; it was not measured.
- **Whoever had only that table and starts the app sees the welcome screen with no explanation**, as the plan and UI-SPEC ask. Opening the table by its link still explains it.
- Server and web version must go out together: the new client needs `moved` in the answer (02-16 deploys both).

## Known Stubs

None. The "Prints" section of the README still waits for screenshots, as before this plan.

## Threat Flags

None. T-02-15-01 to T-02-15-04 have tests or the text on screen.

## Verification Results

- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run check:pins`: exit 0 (build and pins ran before `f328e00`, which touches only the server)
- `npx vitest run`: 87 files, 1531 tests passed
- `npm run smoke:local`: passed; the local server was stopped
- Every acceptance criterion was run again after the last commit and passed.

## Issues Encountered

The first browser run also failed to show the S4 notice. That was the script reloading the page in the middle of a navigation; a clean start shows it.

## User Setup Required

None.

## Next Phase Readiness

- 02-16 can go on. ACCS-05 and ACCS-06 stay Pending, because 02-16 declares them too and observes them with people.
- Nothing was pushed or deployed.

## Self-Check: PASSED

- The four created files exist.
- Commits `64ec79e`, `ae24bdd`, `8849c83` and `f328e00` are on master.
