---
phase: 02-feed-completo-e-segredos-por-assento
plan: 02
subsystem: feed
tags: [visibility, whisper, protocol-v2, feed-windows, durable-objects, zod, redux-toolkit, react]

requires:
  - phase: 02-01
    provides: "TableRoom schema v4 (events.audience/recipients/target_seq, seats.status, seats_revision), chapters with revision, chapterToShow, isNewerRevision, test fixtures"
provides:
  - "Core visibility: audienceSchema (table | whisper), Viewer, visibleTo (the only visibility rule)"
  - "Core sync: FeedState, emptyFeedState, applySnapshot, receiveEvents, applyChapters, storyMissing, isLateSnapshot"
  - "Wire version 2: TableEvent.audience/targetSeq, Seat.status, SeatList (revision + items), FeedPage, NOT_IN_PAGES, Snapshot by windows with headSeq, postMessage channel story"
  - "TableRoom.fanOutEvents, readVisible, viewers, seatList, bumpSeatsRevision; broadcast cannot take events (compile time)"
  - "limitReadsByDevice (read: bucket) on GET /snapshot"
  - "Desktop: tableSlice.feed and seatsRevision, one chat per session, missing-story read in socket.ts"
  - "Test helpers: visibleEvents (server), makePage and makeSeatList (desktop)"
affects: [02-03, 02-04, 02-05, 02-06, 02-07, 02-08, 02-12, 02-13, 02-14, 02-15]

actuals:
  tokens: 38516
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "Two chokepoints for events: fanOutEvents (sockets) and readVisible (HTTP), both over core visibleTo"
    - "Client feed rules live in core sync.ts; the slice only delegates and guards the table id"
    - "Every list the room sends is { revision, items } and is kept only when isNewerRevision"

key-files:
  created:
    - packages/core/src/visibility.ts
    - packages/core/src/sync.ts
    - packages/core/test/visibility.test.ts
    - packages/core/test/sync.test.ts
  modified:
    - packages/core/src/{events,index,limits,messages,protocol,revision,seats}.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/src/http/ratelimit.ts
    - apps/server/src/http/routes/tables.ts
    - apps/server/test/{helpers,chapters.test,invites.test,join.test,me.test,messages.test,migration.test,presence.test,tables.test,ws.test}.ts
    - apps/desktop/src/store/tableSlice.ts
    - apps/desktop/src/services/{api,socket}.ts
    - apps/desktop/src/features/feed/{rows.ts,FeedList.tsx,EmptyFeed.tsx}
    - apps/desktop/src/routes/TableScreen.tsx
    - apps/desktop/src/test/fixtures.ts
    - scripts/{smoke,skeleton-check}.mjs

key-decisions:
  - "postMessage answers the author's event through readVisible (seq = ?), so no HTTP body carries an event row that skipped the filter"
  - "An audience value other than 'table' is read as a whisper, so an unexpected row is hidden from third players instead of shown"
  - "syncedThrough moves only with a snapshot; live events never advance it, so a gap cannot be hidden"
  - "FeedList is keyed by table and viewed session: a new session is a new instance, with no scroll position carried over"
  - "A missing story is read by one snapshot at a time; a failed read is not repeated until the next push or reconnection"

patterns-established:
  - "Leak tests insert whisper rows with raw SQL or call fanOutEvents through runInDurableObject, then assert on the raw body or the absence of a frame"
  - "Socket tests reset the shared app store in beforeEach by opening a random table id"

requirements-completed: []

coverage:
  - id: D1
    description: "visibleTo: table event for everyone; whisper for author, recipients and the GM (listed or not); hidden from a third player"
    requirement: "ACCS-06"
    verification:
      - kind: unit
        ref: "packages/core/test/visibility.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "Snapshot and socket fan-out filter events per seat; a third player gets neither the text nor a frame; an inactive seat gets no events"
    requirement: "ACCS-06"
    verification:
      - kind: integration
        ref: "apps/server/test/tables.test.ts#what each seat gets (ACCS-06, Phase 2 D-25)"
        status: pass
      - kind: integration
        ref: "apps/server/test/ws.test.ts#WebSocket fan-out per seat (ACCS-06, Phase 2 D-25)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Snapshot by windows: last 50 visible rows of the current session and of the Conversa, hasMoreBefore counts visible rows only, headSeq, own rate limit bucket"
    requirement: "FEED-06"
    verification:
      - kind: integration
        ref: "apps/server/test/tables.test.ts#windows (Phase 2 D-13)"
        status: pass
    human_judgment: false
  - id: D4
    description: "After Sessão 2 opens, its window starts empty for GM and player, without chapter.opened"
    requirement: "FEED-06"
    verification:
      - kind: integration
        ref: "apps/server/test/chapters.test.ts#starts a clean chat"
        status: pass
    human_judgment: false
  - id: D5
    description: "Late or out-of-order answers never undo newer state (session on screen, titles, seats, own seat)"
    requirement: "FEED-06"
    verification:
      - kind: unit
        ref: "packages/core/test/sync.test.ts"
        status: pass
      - kind: unit
        ref: "apps/desktop/src/store/tableSlice.test.ts"
        status: pass
    human_judgment: false
  - id: D6
    description: "A missing story window is read once by the socket service and filled"
    verification:
      - kind: unit
        ref: "apps/desktop/src/services/socket.test.ts#the story of the session on screen is missing (Phase 2 D-13)"
        status: pass
    human_judgment: false
  - id: D7
    description: "The app shows one chat per session and moves the person to Sessão 2 with a clean feed"
    requirement: "FEED-06"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/routes/TableScreen.test.tsx#when the GM opens the next session (Phase 2 D-13)"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/feed/FeedList.test.tsx"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check: two local windows, the GM opens Sessão 2 from the notice of a closed Sessão 1 and both feeds start clean with 'Sessão 2 começou · …'"

duration: 14min
completed: 2026-12-22
status: complete
---

# Phase 2 Plan 02: Um chat por sessão, filtrado por assento Summary

**Wire version 2 with one feed window per session: the room sends events only through two per-seat filters over core `visibleTo`, and the client places snapshots, pushes and live events with the pure `sync.ts` rules, so a late answer never undoes newer state.**

## Performance

- **Duration:** 14 min
- **Started:** 2026-12-22T12:21:51Z
- **Completed:** 2026-12-22T12:35:22Z
- **Tasks:** 2
- **Files modified:** 48 (1821 insertions, 416 deletions)

## Accomplishments

- Opening "Sessão 2" gives everyone a clean chat; the previous session no longer shares the list.
- The server already filters every outbound event per seat. No command sends a whisper yet (02-04), so the proof uses rows written straight to SQL and a direct call to `fanOutEvents`.
- `broadcast` refuses an `events` message at compile time, so a new command cannot skip the filter by accident.
- Seat lists now carry a revision, like chapters, and an old snapshot cannot bring back an old name.
- If the session on screen has no messages loaded, the socket service reads them once.

## Final shape of `FeedState`

In `packages/core/src/sync.ts`; the store holds it in `tableSlice.feed`:

```ts
type FeedState = {
	chapters: Chapter[];
	chaptersRevision: number | null; // null until a list arrived
	viewedChapter: number | null; // the session on screen
	story: FeedPage | null; // its window; null while it has to be loaded (storyMissing)
	conversation: FeedPage | null; // events with no chapter
	pending: TableEvent[]; // waiting for the snapshot, their chapter or their window
	syncedThrough: number | null; // headSeq of the last snapshot applied
};
```

Functions: `applySnapshot`, `receiveEvents`, `applyChapters`, `storyMissing`, `isLateSnapshot`. All pure; a test runs the first three on deeply frozen input.

## Task Commits

1. **Task 1 (tracer): O mestre abre a Sessão 2 e o chat começa limpo para todos, filtrado por assento**
   - `e81b97c` test(02-02): add failing core tests for visibility, windows and wire version 2 (RED)
   - `64bb328` feat(02-02): the GM opens Sessão 2 and the feed starts clean, filtered per seat (GREEN, server, desktop, scripts)
2. **Task 2: Uma resposta atrasada nunca tira a pessoa da sessão atual**
   - `fc01543` test(02-02): add failing tests for late answers and a missing story window (RED)
   - `dc4b89f` feat(02-02): a late answer never moves the person off the current session (GREEN)

## Decisions Made

- The author's own event in the `POST /messages` answer is read back through `readVisible`. It costs one read by primary key and keeps the rule "no event row in an HTTP body outside the filter" without exceptions.
- `toAudience` treats anything other than `table` as a whisper: a bad value hides the row from third players.
- `syncedThrough` moves only with a snapshot. If live events moved it, a missed event below them would look already received.
- `NOT_IN_PAGES` keeps `chapter.opened` out of page reads; the start line is drawn from the chapter itself, once nothing comes before the window.
- After a snapshot that is still older than the push that asked for it, one more read is made. After a failed read, none is made until the next push or reconnection.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Test files outside the plan's list**
- **Found during:** Task 1
- **Issue:** the version 2 shapes also break `apps/server/test/invites.test.ts` and `Composer.test.tsx`, `ConnectionBanner.test.tsx` and `OpenChapterDialog.test.tsx` in the desktop app.
- **Fix:** only their literals and selectors changed; what they assert is the same.
- **Committed in:** 64bb328

**2. [Rule 2 - Missing critical] `isLateSnapshot` exported from core**
- **Found during:** Task 2
- **Issue:** `applySnapshot` ignored the feed of a late snapshot, but the slice still took its `mySeatId` and `table`.
- **Fix:** the test for "late" became a core function used by both.
- **Committed in:** dc4b89f

---

**Total deviations:** 2 auto-fixed (1 blocking, 1 missing critical)
**Impact on plan:** none on scope. `StoryNotice.tsx` and `strings.ts` were in the plan's file list and needed no change.

## TDD Gate Compliance

- Task 1: RED `e81b97c` (39 core tests failing) then GREEN `64bb328`. Server and desktop tests of this task were written together with the code, in the GREEN commit.
- Task 2: RED `fc01543` then GREEN `dc4b89f`. Four cases failed as expected: `isLateSnapshot`, the slice's late snapshot, and the two socket reads. The other new cases passed at once, because Task 1 already required all the `sync.ts` rules and the revision steps; they are proof, not new behavior.

## Issues Encountered

- `prettier --write apps` also reformatted 15 files in `apps/desktop/src/components/ui` (shadcn style, not in `.prettierignore`). They were restored to HEAD before any commit and are not in this plan's diff. `npm run format` would do the same today.
- Tracer gate: same rule as 02-01 (`human_verify_mode: end-of-phase`). The tracer's `<verify>` was run again from the commit, all green, and its `<human-check>` waits for the end-of-phase UAT (coverage D7).

## Verification Results

- `npx vitest run`: 58 files, 536 tests passed
- `npm run typecheck`, `npm run lint`, `npm run build`: exit 0
- `npm run smoke:local`, `npm run check:skeleton`: exit 0, only `ok:` lines besides wrangler output

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Ready for 02-03 (the Conversa on screen). Until then "{nome} entrou na mesa." and "criou a mesa" are stored and delivered in the Conversa window but shown nowhere, as the plan expected (D-34).
- FEED-06 and ACCS-06 stay Pending (they close in 02-08 and 02-15).
- Deploy reminder for the author (not done here): version 2 breaks version 1 both ways. Server and web go out together, and the installed app needs a new build.

---
*Phase: 02-feed-completo-e-segredos-por-assento*
*Completed: 2026-12-22*

## Self-Check: PASSED

The 4 created files found on disk; commits e81b97c, 64bb328, fc01543, dc4b89f found in git log.
