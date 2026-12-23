---
phase: 02-feed-completo-e-segredos-por-assento
plan: 13
subsystem: auth
tags: [recovery-code, seat, device, invite, durable-objects, migration, leak-test, privacy, zod]

requires:
  - phase: 02-01
    provides: "recovery_codes and seat_moves tables, seats.status and nullable device_id, seats_revision (migration v4)"
  - phase: 02-04
    provides: "READ_PATHS, SeatRecorder and the leak matrix"
  - phase: 02-05
    provides: "Sync that reloads the table when the answer belongs to another seat"
  - phase: 02-12
    provides: "A read cursor per seat"
provides:
  - "GET, POST and DELETE /api/tables/:tableId/seats/:seatId/recovery (GM only)"
  - "TableRoom.redeemCode, recoveryState, canRecoverSeat, setRecovery, revokeRecovery; memberOf answers seat_moved"
  - "preview and join of /api/invites/:code answer both kinds of code (codePreviewSchema, by kind)"
  - "Directory v3: memberships.moved_at and moveMembership"
  - "Core: recoveryStatus, recoveryStateSchema, RECOVERY_TTL_MS, SEAT_MOVED_CLOSE, seat:recover, seat.recovered, recovery_expired/used/revoked, seat_moved"
  - "Desktop: RecoveryDialog (generate and copy), S2 with a recovery code, ensureDeviceForSeat, getRecovery/createRecovery/revokeRecovery"
affects: [02-14, 02-15, 02-16, phase-3.1]

actuals:
  tokens: 27069
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "A credential is redeemed in one transaction with every check before the first write; closing sockets and pushing come after the commit"
    - "'Writes nothing' is proven by comparing every stored row of the room and of the Directory before and after"
    - "The preview says what the redeem would answer, for that same device"

key-files:
  created:
    - packages/core/src/recovery.ts
    - packages/core/test/recovery.test.ts
    - apps/server/src/http/routes/recovery.ts
    - apps/server/test/recovery.test.ts
    - apps/desktop/src/features/recovery/RecoveryDialog.tsx
  modified:
    - packages/core/src/{limits,errors,events,invite,protocol,seats,index}.ts
    - packages/core/test/{invite,seats}.test.ts
    - apps/server/src/rooms/{TableRoom,Directory,migrations}.ts
    - apps/server/src/http/{auth,routes/invites}.ts
    - apps/server/src/index.ts
    - apps/server/test/{helpers,invites.test,leak.test,migration.test,unknown-table.test}.ts
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/store/identitySlice.ts
    - apps/desktop/src/features/participants/{ParticipantRow,ParticipantsPanel,ParticipantsPanel.test}.tsx
    - apps/desktop/src/features/participants/{order,order.test}.ts
    - apps/desktop/src/features/feed/{FeedItem,FeedItem.test,SystemLine}.tsx
    - apps/desktop/src/features/conversation/{ConversationItem,ConversationPanel.test}.tsx
    - apps/desktop/src/features/identity/NameDialog.test.tsx
    - apps/desktop/src/routes/{JoinScreen,JoinScreen.test}.tsx
    - apps/desktop/src/strings.ts

key-decisions:
  - "Read cursors stay with their seat: the recovered seat goes on from its own, and never takes the cursor of the seat it replaced"
  - "When a seat becomes inactive, the active recovery code it had is revoked in the same transaction, so nobody can sit there again"
  - "The preview says 'ok' to the very device that used the code and still holds the seat, because redeeming again gives it a success; everybody else reads 'used'"
  - "A code for the GM seat is refused with 403 forbidden; for a seat that is not there or is inactive, 404 not_found. A player always hears 403, whatever the target"
  - "S2 sends nothing without a preview: a failed one is asked for again by the click, so a recovery code never goes out as an invite with a typed name"

patterns-established:
  - "Every room method finds the caller through memberOf, which is the only place that says seat_moved"
  - "SeatRecorder.moved = true: checkReadPath then demands the exact 410 on every path, also on the ones added later"
  - "deviceOf(c) reads the device on a public route without demanding one"

requirements-completed: []

coverage:
  - id: D1
    description: "The GM makes a 24-hour code for one player seat; a new device redeems it and gets the seat, its messages, a whisper it had received and its own read cursor"
    requirement: "ACCS-05"
    verification:
      - kind: integration
        ref: "apps/server/test/recovery.test.ts#a code from the GM gives a player their seat back (ACCS-05, Phase 2 D-20 to D-22)"
        status: pass
      - kind: unit
        ref: "packages/core/test/recovery.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "The old device loses the seat at once: tickets deleted, sockets closed with 4001, 410 seat_moved on the 20 calls it can make, and its other tables untouched"
    requirement: "ACCS-05"
    verification:
      - kind: integration
        ref: "apps/server/test/recovery.test.ts#the old device after the move (Phase 2 D-22, T-02-13-02)"
        status: pass
    human_judgment: false
  - id: D3
    description: "After the move a new whisper reaches the new device and never the old one, live or read; whispers to a replaced seat stay with their author and the GM"
    requirement: "ACCS-06"
    verification:
      - kind: integration
        ref: "apps/server/test/leak.test.ts#whispers after a seat moved to another device (ACCS-05, ACCS-06, Phase 2 D-22, D-26)"
        status: pass
    human_judgment: false
  - id: D4
    description: "A newer seat of the same device becomes inactive and leaves the participants, the 'Para:' list, the presence and the count of 6"
    requirement: "ACCS-05"
    verification:
      - kind: integration
        ref: "apps/server/test/recovery.test.ts#a device that already had a newer seat at the table (Phase 2 D-23)"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/participants/ParticipantsPanel.test.tsx#an inactive seat is in no list and in no number (Phase 2 D-23)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Expired, used, cancelled, replaced and unknown codes, the GM's own device and players are refused, and nothing is written"
    requirement: "ACCS-05"
    verification:
      - kind: integration
        ref: "apps/server/test/recovery.test.ts#a code that is no good writes nothing (Phase 2 D-21)"
        status: pass
      - kind: integration
        ref: "apps/server/test/recovery.test.ts#who may make and use a code (T-02-13-04, T-02-13-05)"
        status: pass
    human_judgment: false
  - id: D6
    description: "A retry from the same device gets the same answer, repairs the index and never marks a device that joined again"
    requirement: "ACCS-05"
    verification:
      - kind: integration
        ref: "apps/server/test/recovery.test.ts#the same device asks again (a retry after a lost answer)"
        status: pass
    human_judgment: false
  - id: D7
    description: "Directory v3 over a v2 database with rows keeps them all, and rows from v2 can move"
    verification:
      - kind: integration
        ref: "apps/server/test/migration.test.ts#Directory migration v2 → v3 (plan 02-13, Phase 2 D-22)"
        status: pass
    human_judgment: false
  - id: D8
    description: "S2 with a recovery code asks no name, creates a device without identity with the seat's name and never renames a known one"
    requirement: "ACCS-05"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/routes/JoinScreen.test.tsx#JoinScreen with a recovery code (ACCS-05, Phase 2 D-21, D-24)"
        status: pass
    human_judgment: false
  - id: D9
    description: "The GM makes a code for Marina in Participantes; in a private window she types it and is back in her seat with her old messages"
    requirement: "ACCS-05"
    verification:
      - kind: manual_procedural
        ref: "Private contexts of headless Edge against the local Worker: 28 and 11 checks passed"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check of Task 1. A script did it; the author has not seen it, and WebView2 was not run"

duration: 24min
completed: 2026-12-23
status: complete
---

# Phase 2 Plan 13: Recuperar o próprio lugar com um código do mestre Summary

**The GM makes a one-use, 24-hour code for a player's seat, and whoever types it in "Entrar com código" gets that seat back on another device. The move is one transaction with every check first; the old device's tickets and sockets die with it, and all it hears from then on is `410 seat_moved`.**

## Performance

- **Duration:** about 24 min
- **Started:** 2026-12-23T06:36Z
- **Completed:** 2026-12-23T06:59Z
- **Tasks:** 2
- **Files:** 41 changed (2402 insertions, 117 deletions)
- **Tests:** 1462 passing in 84 files (1397 before the plan): core 359, server 272, desktop 831

## Accomplishments

- `TableRoom.redeemCode` moves the seat; invites keep going through `join`, unchanged but for clearing the mark of a device that joins again.
- The old device gets the same 410 on every route of the table, `read-cursor` and the new recovery routes included. The test calls 20 of them before the move (control) and after it.
- A device that had joined again with the group's invite becomes its old seat. The newer one stays only as the name of its messages.
- The Directory went from v2 to v3 with rows in it, in a test and also in the local development database (181 memberships kept).
- D3 opens from the "⋯" of a player's row, makes the code and copies it. S2 tells the two kinds of code apart by itself.

## Task Commits

1. **Task 1 (tracer): the code in Participantes and the seat back on a new device** - `b14e45e` (feat)
2. **Task 2 RED: server guards, and failing tests for inactive seats in Participantes** - `cc7d687` (test)
3. **Task 2 GREEN** - `52ac24c` (feat)
4. **Two guards the mutation check asked for** - `8715819` (test)

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] A code of the replaced seat stayed good**
- **Found during:** Task 1
- **Issue:** the plan makes the newer seat inactive but does not mention a recovery code the GM might have made for it. Its preview would have said "ok" for a seat nobody can have.
- **Fix:** that code is revoked in the same transaction. Redeeming also refuses an inactive seat on its own.
- **Commit:** b14e45e

**2. [Rule 2 - Missing critical] Presence after the move**
- **Issue:** a computer that is asleep never answers the close, so the seat would stay "online" without anybody there.
- **Fix:** presence is computed again right after the move, with a test where the room never hears about the closed socket.
- **Commits:** b14e45e, 8715819

### Differences from the plan's text

- `identitySlice.ts` was not in the list: it has a new thunk, `ensureDeviceForSeat`, because `ensureDevice` renames a known device when the text differs.
- `rows.ts` was in the list and needed no change. `ConversationItem.tsx`, which was not, draws the "voltou à mesa" line.
- `RecoveryDialog` already has its loading and error states, and the refusals of a recovery code already show in S2. The typed union needs them, and without them a failed load would offer "Gerar código". What 02-14 adds is still missing: message, validity, cancel, "Você vai voltar como…" and the line about the replaced seat.
- The Directory upgrade test is in `migration.test.ts`.

**Total deviations:** 2 auto-fixed (missing critical). **Impact:** no scope added, no dependency added.

## TDD Gate Compliance

- Task 2: RED `cc7d687` (3 desktop tests failing), GREEN `52ac24c`. All its server tests passed at once, as the plan expected: they are guards over Task 1, and the mutation check is what shows they can fail.
- Task 1 is a tracer without `tdd`: its tests are in the same commit.

## Mutation check

Forty changes were made in the source one at a time, tested and reverted. 38 made tests fail. Two survived, "presence keeps the old sockets" and "an invite join keeps the old mark"; each got a test (`8715819`) and fails now. Among the 40: tickets or sockets that survive the move, no status check, a used code good for anybody, the retry open to any device, the GM seat lost, a player making codes, no revision bump, a silent move, the old device id in the answer or in the event, every table of the device marked as moved, and the recovered seat taking the other cursor.

How the old device id is proven private: it is searched in every raw answer and frame given to the GM, a third player, the new device and the old one. The control is `GET /api/devices/me`, the one place that has it.

## Browser check

Private windows of headless Edge with the local Worker, 39 checks in two scripts, all passing in the last runs:

- the plan's human-check, from the "⋯" of the row to the recovered table, with the old message and the whisper;
- a whisper sent after the move reaches the new window and never the old one, which was open all the time;
- the same code in a third window: "já foi usado", button off;
- a window of 500px: D3 opens over the Sheet and nothing overflows;
- two windows of the same computer, one with the table open as the newer seat: when the other redeems, the open one follows by itself.

In the first runs four checks failed because of the scripts: a click during the closing animation of a dialog, and expected texts without the number of a repeated name.

The scripts are temporary and were not committed. They left tables named "Checagem de recuperação" and "Checagem de lugar duplicado" in the local development database.

## Tracer gate

The `<verify>` of Task 1 passed in full right before its commit, and so did its browser check. There was no stop: `human_verify_mode` is `end-of-phase`.

## Not verified (pending for the author)

- **Task 1 (human-check):** local, GM and Ana in two windows: the GM creates a code for Ana; in a private window, "Entrar com código" shows the recovery card, and "Recuperar meu lugar" opens the table as Ana, with her old messages. A script did it; nobody judged how it looks and feels.
- WebView2 (the installed app) was not run, only Edge.
- Nobody listened with a screen reader.
- No beginner has used it yet (D-24): that is 02-16, after 02-14 and 02-15.
- The Directory migration has not run in production. It runs by itself at the deploy of 02-16.

## Known Limits

- **Names with a number (author should know):** when somebody joined twice with the same name, the seats show "Ana (1)" and "Ana (2)" (WR-04 of this phase), and an inactive seat counts. After the recovery the person stays "Ana (1)" for good, with no "(2)" in the participants. Renaming the device takes the number away. **Fixed after the plan (7d5c656, author's decision, 2026-12-23):** the only active "Ana" has no number; the inactive seat is "Ana (2)".
- **The recovered seat takes the name of the device.** A known device that comes back changes the name on the old messages too (D-04). S2 does not say so yet; "Você vai voltar como…" is in 02-14.
- Whispers sent to the newer seat are not visible from the recovered one (flagged in the plan), and what the newer seat wrote in the Conversa can count as unread for the recovered one.
- **Until 02-15 (local only):** the old device's app treats `seat_moved` like any failure, so an open table keeps trying and shows the connection banner. Nothing leaks.
- If the first redeem hangs between the room and the index while the old device joins again, that late call can still hide the table from the old device's list. Joining again shows it. A retry does not have this problem.
- The preview has a new required field (`kind`): the new app and the new server go out together, as already planned for 02-16.

## Known Stubs

None.

## Threat Flags

None: the new routes, the redeem and the preview are in the plan's threat model, and its mitigations are in place.

## Verification Results

- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run check:pins`: exit 0
- `npx vitest run`: 84 files, 1462 tests passed
- `npm run smoke:local`: exit 0. It does not redeem a recovery code.
- Prettier: every changed file passes.

## Issues Encountered

None. The rate-limit flake of `deferred-items.md` did not happen, but the new "31st try" test can have it too.

## User Setup Required

None.

## Next Phase Readiness

- 02-14 has everything it needs from the server: `revokeRecovery`, `replacesSeatName` and the four statuses.
- 02-15: `SEAT_MOVED_CLOSE` and `seat_moved` are ready; `listTables` leaves moved rows out, and `moved_at` keeps what the `moved` list needs.
- ACCS-05 and ACCS-06 stay Pending until 02-15.
- Nothing was pushed or deployed.

## Self-Check: PASSED

- The created files exist.
- Commits b14e45e, cc7d687, 52ac24c and 8715819 are on master.
