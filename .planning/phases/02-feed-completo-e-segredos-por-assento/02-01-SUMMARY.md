---
phase: 02-feed-completo-e-segredos-por-assento
plan: 01
subsystem: feed
tags: [chapters, durable-objects, sqlite-migration, zod, redux-toolkit, react]

requires:
  - phase: 01
    provides: "TableRoom (v3 schema), event log with seq, device identity, WebSocket fan-out, feed UI, composer"
provides:
  - "Core chapter rules: chapterSchema, chapterTitleSchema, openChapterSchema, chapterListSchema (revisioned), openChapterOf, currentChapter, nextChapterNumber, chapterToShow"
  - "Core isNewerRevision (the one ordering rule for lists the room sends)"
  - "SeatAction chapter:manage (gm only); error codes no_open_chapter (409) and not_found (404)"
  - "Event types chapter.opened / chapter.closed / chapter.reopened; TableEvent.chapterNumber; Snapshot.chapters; `chapters` push (protocol v1, additive)"
  - "TableRoom schema v4 (FROZEN): events.chapter_number/recipients/target_seq, table_meta.chapters_revision/seats_revision, tables chapters, read_cursors, recovery_codes, seat_moves, seats rebuilt with status"
  - "TableRoom.openChapter, memberOf, checkSeatAction, chapterList, bumpChaptersRevision; postMessage gated on an open chapter"
  - "POST /api/tables/:tableId/chapters; app.notFound answers not_found"
  - "Desktop: tableSlice.chapters/chaptersRevision, chaptersUpdated, openNextChapter thunk, api.openChapter, chapterName, formatDayMonthTime, OpenChapterDialog (D4), StoryNotice, session lines in the feed, shared test fixtures"
affects: [02-02, 02-03, 02-05, 02-06, 02-07, 02-08, 02-12, 02-13, 02-14, 02-15]

actuals:
  tokens: 22313
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "List revision bumped in the same transaction as every change; clients keep a list only when isNewerRevision"
    - "Chapter commands: parse, hasSchema, then one transactionSync (permission inside), push `chapters` before the events"
    - "One D4 instance owned by TableScreen; children get an onOpenChapter callback"
    - "Desktop test literals built with src/test/fixtures.ts (makeSeat, makeEvent, makeChapter, makeChapterList, makeSnapshot)"

key-files:
  created:
    - packages/core/src/chapters.ts
    - packages/core/src/revision.ts
    - packages/core/test/chapters.test.ts
    - apps/server/src/http/routes/chapters.ts
    - apps/server/test/chapters.test.ts
    - apps/server/test/migration.test.ts
    - apps/desktop/src/test/fixtures.ts
    - apps/desktop/src/features/chapters/labels.ts
    - apps/desktop/src/features/chapters/OpenChapterDialog.tsx
    - apps/desktop/src/features/chapters/StoryNotice.tsx
    - apps/desktop/src/features/composer/ids.ts
  modified:
    - packages/core/src/{errors,events,index,limits,protocol,seats}.ts
    - apps/server/src/rooms/{migrations,TableRoom}.ts
    - apps/server/src/http/app.ts
    - apps/server/src/index.ts
    - apps/server/test/{helpers,messages.test,ws.test,unknown-table.test}.ts
    - apps/desktop/src/store/tableSlice.ts
    - apps/desktop/src/services/{api,socket}.ts
    - apps/desktop/src/features/feed/{rows,FeedList,FeedItem,SystemLine,EmptyFeed}.tsx
    - apps/desktop/src/routes/TableScreen.tsx
    - apps/desktop/src/strings.ts
    - scripts/smoke.mjs

key-decisions:
  - "openChapterSchema: title optional and normalized to null; chapterTitleSchema also accepts null, so the room can re-parse what the route already parsed"
  - "A clientCmdId already used by the same seat for another command type answers invalid_input (postMessage and openChapter), instead of returning the wrong event or hitting the UNIQUE constraint"
  - "D4 lives once in TableScreen (FeedList/EmptyFeed/StoryNotice get onOpenChapter), so its focus hand-off to the composer survives the empty state unmounting"
  - "The story footer shows StoryNotice only once the seat and a chapter list are known (chaptersRevision !== null), so the composer's Conectando… state never flashes the notice"
  - "TableRoom v4 SQL ran as RESEARCH wrote it (HAVING without GROUP BY accepted by Durable Object SQLite); additions: recovery_codes.moved_from_device_id and table_meta.chapters_revision/seats_revision, per the plan"

patterns-established:
  - "Revisioned list: { revision, items } read in one synchronous call; bump only on a real change"
  - "Migration proof test: runMigrations(slice(0, N)) + raw v(N) rows + evictDurableObject, then assert over HTTP and raw SQL"

requirements-completed: []

coverage:
  - id: D1
    description: "GM opens a chapter (optional title up to 60 chars), one open at a time, numbers 1, 2, 3 with no gap, revision +1 per opening, idempotent retry, player refused"
    requirement: "FEED-06"
    verification:
      - kind: unit
        ref: "packages/core/test/chapters.test.ts"
        status: pass
      - kind: integration
        ref: "apps/server/test/chapters.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "Story posts refused with 409 no_open_chapter while no chapter is open; posts store the open chapter's number"
    requirement: "FEED-06"
    verification:
      - kind: integration
        ref: "apps/server/test/messages.test.ts#open chapter (Phase 2 D-15)"
        status: pass
      - kind: e2e
        ref: "npm run smoke:local"
        status: pass
    human_judgment: false
  - id: D3
    description: "Sockets receive the `chapters` push before the events of the opening (chapter.closed then chapter.opened)"
    requirement: "FEED-06"
    verification:
      - kind: integration
        ref: "apps/server/test/chapters.test.ts#pushes `chapters` to the sockets before the `events` frame"
        status: pass
      - kind: e2e
        ref: "npm run smoke:local"
        status: pass
    human_judgment: false
  - id: D4
    description: "Migration v4 turns a Phase 1 (v3) room's story into a closed Sessão 1; system-only tables get zero chapters; a second run changes nothing"
    requirement: "FEED-06"
    verification:
      - kind: integration
        ref: "apps/server/test/migration.test.ts"
        status: pass
    human_judgment: false
  - id: D5
    description: "Client keeps a chapter list only when its revision is higher (late snapshot never reverts a newer push)"
    verification:
      - kind: unit
        ref: "apps/desktop/src/store/tableSlice.test.ts#chapter lists ordered by revision"
        status: pass
      - kind: unit
        ref: "apps/desktop/src/services/socket.test.ts#hands a `chapters` push to the slice"
        status: pass
    human_judgment: false
  - id: D6
    description: "Unknown /api route answers 404 not_found; the chapters route writes nothing for a made-up table id"
    verification:
      - kind: integration
        ref: "apps/server/test/unknown-table.test.ts"
        status: pass
    human_judgment: false
  - id: D7
    description: "D4 dialog, session start/end lines, empty states and the story footer notice (copy, buttons, retry with the same clientCmdId, focus to composer)"
    requirement: "FEED-06"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/chapters/OpenChapterDialog.test.tsx"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/chapters/StoryNotice.test.tsx"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/feed/FeedList.test.tsx"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/routes/TableScreen.test.tsx"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check: new table → 'Abrir Sessão 1' with the title 'O porão' → 'Sessão 1 começou · …' and the narration live in a second window joined as a player (npm run dev:server + npm run dev:web); look and feel is not asserted by tests"

duration: 19min
completed: 2026-12-21
status: complete
---

# Phase 2 Plan 01: A Sessão 1 Summary

**Chapters end to end on the current feed: core rules with a revisioned chapter list, TableRoom migration v4 (frozen) that puts Phase 1 stories in a closed "Sessão 1", the GM-only `POST /chapters` command that gates story posts, and the D4 dialog, session lines and story-footer notice in the app.**

## Performance

- **Duration:** 19 min
- **Started:** 2026-12-21T18:33:40Z
- **Completed:** 2026-12-21T18:52:28Z
- **Tasks:** 2
- **Files modified:** 55 (2247 insertions, 207 deletions)

## Accomplishments

- The GM opens "Sessão 1" (optional title, 60 chars max), narrates inside it, and players read it live; opening the next one closes the current one in the same transaction.
- Story messages are refused with 409 `no_open_chapter` until a session is open; the app shows why in the story footer instead of the composer.
- TableRoom v4 migrates a Phase 1 room in SQL: its narration, actions and speech go into a closed "Sessão 1"; a table with only system events gets no chapter (D-36). Proven by a test that builds the v3 room first.
- Every chapter list travels with the room's chapter revision, and the client keeps a list only when it is newer, so a late snapshot can never bring an older list back.
- Unknown `/api` routes now answer `not_found` (IN-04).

## Task Commits

1. **Task 1 (tracer): O mestre abre a Sessão 1, narra nela e o jogador lê ao vivo**
   - `3d06930` test(02-01): add failing core tests for chapters and revisions (RED)
   - `32b47e4` feat(02-01): GM opens Sessão 1 and the story happens inside it (GREEN, server, desktop)
2. **Task 2: Mesa da Fase 1 vira "Sessão 1" encerrada e o rodapé explica quando não dá para escrever**
   - `078beb0` test(02-01): add v3-to-v4 migration proof and failing story footer tests (RED)
   - `238d365` feat(02-01): story footer explains a closed session; smoke opens Sessão 1 (GREEN)

## Files Created/Modified

- `packages/core/src/chapters.ts` - chapter schemas, revisioned list, lifecycle rules, `chapterToShow`
- `packages/core/src/revision.ts` - `isNewerRevision`
- `packages/core/src/{errors,seats,events,protocol,limits}.ts` - new codes, `chapter:manage`, chapter event types and `chapterNumber`, `chapters` push, `MAX_CHAPTER_TITLE_CHARS`
- `apps/server/src/rooms/migrations.ts` - TableRoom v4 (frozen)
- `apps/server/src/rooms/TableRoom.ts` - `openChapter`, `memberOf`, `checkSeatAction`, `chapterList`, `bumpChaptersRevision`, gated `postMessage`, snapshot with chapters
- `apps/server/src/http/routes/chapters.ts` - `POST /api/tables/:tableId/chapters`
- `apps/server/test/{chapters,migration}.test.ts` - command and migration proofs; `helpers.ts` gained `tableWith`, `openChapter`, `postStory`, `snapshotOf`, `seatIdOf`
- `apps/desktop/src/test/fixtures.ts` - shared test data for wire shapes
- `apps/desktop/src/features/chapters/{OpenChapterDialog,StoryNotice}.tsx`, `labels.ts` - D4, footer notice, `chapterName`
- `apps/desktop/src/features/feed/*` - session start/end lines, chapter empty states, follow-scroll on the last visible row
- `apps/desktop/src/store/tableSlice.ts` - `chapters`, `chaptersRevision`, `chaptersUpdated`, `openNextChapter`
- `scripts/smoke.mjs` - checks `no_open_chapter`, opens Sessão 1, waits for the `chapters` push

## Final v4 SQL vs RESEARCH

Ran as written in RESEARCH "Runtime State Inventory" (the aggregate insert with `HAVING COUNT(*) > 0` and no `GROUP BY` is accepted by Durable Object SQLite, no constant `GROUP BY` needed). Differences, all from the plan: `recovery_codes` also has `moved_from_device_id`; `table_meta` gains `chapters_revision` and `seats_revision` (`INTEGER NOT NULL DEFAULT 0`); one statement per string.

## Decisions Made

- `openChapterSchema` title is optional and becomes `null`; `chapterTitleSchema` accepts `null` too, so the room re-parses the route's output (validation twice) without failing.
- A clientCmdId the same seat already used for another command type answers `invalid_input` (in `postMessage` and `openChapter`).
- D4 is owned once by `TableScreen`; `FeedList`, `EmptyFeed` and `StoryNotice` receive `onOpenChapter`. Reason: the empty state unmounts the moment Sessão 1 opens, and a dialog living inside it would lose the focus hand-off to the composer.
- The story footer swaps to `StoryNotice` only after the seat and a chapter list are known, so the Phase 1 "Conectando…" composer state never flashes the notice.
- The composer's textarea got `id="story-composer"` (`features/composer/ids.ts`) so D4 can focus it on close.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] clientCmdId reused across command types**
- **Found during:** Task 1 (TableRoom.openChapter)
- **Issue:** `events` has `UNIQUE (seat_id, client_cmd_id)`. A GM reusing a message's clientCmdId for an opening would hit the constraint (500), and `postMessage` would return a `chapter.opened` event as if it were the posted message.
- **Fix:** both commands compare the stored event's type and answer `invalid_input` on a mismatch.
- **Files modified:** apps/server/src/rooms/TableRoom.ts
- **Verification:** server suite green
- **Committed in:** 32b47e4

**2. [Rule 3 - Blocking] D4 moved out of the empty state**
- **Found during:** Task 1 (OpenChapterDialog)
- **Issue:** with D4 inside `EmptyFeed`, a successful opening unmounts the dialog together with the empty state, so "focus in the composer after success" could not work.
- **Fix:** a single D4 in `TableScreen`, opened through an `onOpenChapter` callback.
- **Files modified:** apps/desktop/src/routes/TableScreen.tsx, features/feed/{FeedList,EmptyFeed}.tsx
- **Verification:** `OpenChapterDialog.test.tsx` focus case, `TableScreen.test.tsx` D4 cases
- **Committed in:** 32b47e4

---

**Total deviations:** 2 auto-fixed (1 missing critical, 1 blocking)
**Impact on plan:** both keep the planned behavior correct; no scope added.

## TDD Gate Compliance

- Task 1: RED `3d06930` (25 core tests failing) then GREEN `32b47e4`.
- Task 2: RED `078beb0` then GREEN `238d365`. The StoryNotice/TableScreen cases failed as expected. The migration test in the same commit passed at once: the plan required the whole v4 SQL in Task 1 (v4 is frozen after this plan), so Task 2's migration file is the proof, not a new implementation.

## Issues Encountered

- Tracer gate: config is interactive but `workflow.human_verify_mode` is `end-of-phase`, so the tracer's `<verify>` was re-run end to end (all green) and the `<human-check>` is left for the end-of-phase UAT (coverage D7) instead of a mid-plan halt.
- `npm run check:skeleton` and `npm run smoke:local` started `wrangler dev` (workerd.exe) without any antivirus interference; both printed only `ok:` lines.

## Verification Results

- `npx vitest run`: 56 files, 477 tests passed (core 98, server 93 + migration, desktop 34 files)
- `npm run typecheck`, `npm run lint`, `npm run build`: exit 0
- `npm run check:skeleton`, `npm run smoke:local`: exit 0, only `ok:` lines

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Ready for 02-02 (per-session chat windows, `visibleTo`, wire v2). The fixtures file is where the event/snapshot shape changes go.
- FEED-06 stays Pending (closes in 02-08), as the plan says.
- Deploy reminder for the author (not done here): server and web must be deployed together, and production rooms migrate to v4 on their first request after the deploy. The Phase 1 installed app will refuse snapshots and pushes that carry the new event types (`chapter.opened`/`chapter.closed` are outside its event enum), so it needs the next build, as RESEARCH "Runtime State Inventory" already expected for 02-02.

---
*Phase: 02-feed-completo-e-segredos-por-assento*
*Completed: 2026-12-21*

## Self-Check: PASSED

All 10 created files found on disk; commits 3d06930, 32b47e4, 078beb0, 238d365 found in git log.
