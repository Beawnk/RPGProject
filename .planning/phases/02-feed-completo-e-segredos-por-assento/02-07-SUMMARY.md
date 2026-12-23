---
phase: 02-feed-completo-e-segredos-por-assento
plan: 07
subsystem: feed
tags: [chapters, navigation, popover, hover, accessibility, durable-objects, redux-toolkit, zod]

requires:
  - phase: 02-02
    provides: "readVisible, FeedState (core sync.ts), revisioned chapter list, leak matrix"
  - phase: 02-06
    provides: "storyNotice, ReopenButton, OpenChapterDialog, TableRoom.changeChapter"
provides:
  - "GET /api/tables/:tableId/chapters/:number/events (end of the session, or ?from=start), TableRoom.chapterPage"
  - "PATCH /api/tables/:tableId/chapters/:number { title }, TableRoom.renameChapter"
  - "Core: requestChapter, chapterLoaded, pageQuerySchema, renameChapterSchema, FeedState.openedFrom"
  - "Desktop: showChapter thunk, storyRequest, feedError, unrequestedStory; getChapterPage, renameChapter"
  - "Desktop: ChapterRail, ChapterList, ChapterTitleDialog (D5), useHoverOpen, formatChapterDates, D4 with a session open"
  - "useFeedScroll({ initial: 'start' | 'end' })"
affects: [02-08, 02-09, 02-10, 02-12, 02-14, 02-15, 02-16]

actuals:
  tokens: 44005
  tasks: 3
  commits: 7

tech-stack:
  added: []
  patterns:
    - "Only the last request of a session counts: the slice holds its requestId and drops every other answer"
    - "A popover that must follow the Tab order is drawn in place (PopoverPrimitive.Content without Portal)"
    - "Hover and command are two ways of opening: only a hover opening closes when the mouse leaves"
    - "What was clicked and goes away leaves the focus on <main>; FeedList takes it when the messages arrive"

key-files:
  created:
    - apps/desktop/src/features/chapters/ChapterRail.tsx
    - apps/desktop/src/features/chapters/ChapterRail.test.tsx
    - apps/desktop/src/features/chapters/ChapterList.tsx
    - apps/desktop/src/features/chapters/ChapterList.test.tsx
    - apps/desktop/src/features/chapters/ChapterTitleDialog.tsx
    - apps/desktop/src/features/chapters/ChapterTitleDialog.test.tsx
    - apps/desktop/src/features/chapters/useHoverOpen.ts
  modified:
    - packages/core/src/{chapters,sync}.ts
    - packages/core/test/{chapters,sync}.test.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/src/http/routes/chapters.ts
    - apps/server/test/{helpers,chapters.test,unknown-table.test}.ts
    - apps/desktop/src/services/{api,sync,socket}.ts
    - apps/desktop/src/services/{sync,socket}.test.ts
    - apps/desktop/src/store/{tableSlice,tableSlice.test}.ts
    - apps/desktop/src/lib/{format,format.test}.ts
    - apps/desktop/src/features/chapters/{labels.ts,labels.test.ts,StoryNotice.tsx,StoryNotice.test.tsx,OpenChapterDialog.tsx,OpenChapterDialog.test.tsx,ReopenButton.tsx}
    - apps/desktop/src/features/feed/{FeedList.tsx,FeedList.test.tsx,useFeedScroll.ts}
    - apps/desktop/src/routes/{TableScreen,TableScreen.test}.tsx
    - apps/desktop/src/strings.ts

key-decisions:
  - "FeedState.openedFrom says where the window on screen starts ('start' only for a closed session somebody chose); showChapter, the scroll and the reopening of the table all read it"
  - "A session's messages that could not be read are asked for again by the person or by the next connection, no longer every 3 s"
  - "A second snapshot never takes away who chose a closed session; coming back to the table, or a D-33 reload, lands on the current one"
  - "A click on the rail's button while only the mouse holds the list open keeps it open instead of closing it"
  - "The layer that swallows the first click covers the whole window, header included, and closes the list on the click"
  - "A player's 'Pedir a próxima sessão' is always about the last closing, whatever session is on screen"
  - "A title change goes through changeChapter with an empty event list; saving the same title writes nothing"

patterns-established:
  - "changeChapter's `change` answers the events it wrote: null = nothing changed, [] = changed without an event"
  - "Component tests with a fake clock stub a global `jest`, or Testing Library hangs after each user event"

requirements-completed: []

coverage:
  - id: D1
    description: "Any member reads any session, from its beginning or its end; whispers of an old session follow visibleTo; both reads are in the leak matrix"
    requirement: "FEED-06"
    verification:
      - kind: integration
        ref: "apps/server/test/chapters.test.ts#GET /chapters/:number/events (FEED-06, Phase 2 D-13)"
        status: pass
      - kind: integration
        ref: "apps/server/test/leak.test.ts#whisper leak matrix (ACCS-06, Phase 2 D-26)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Late pages, double requests and second snapshots never show another session nor hide a message"
    requirement: "FEED-06"
    verification:
      - kind: unit
        ref: "packages/core/test/sync.test.ts#reading any chapter (FEED-06, Phase 2 D-13)"
        status: pass
      - kind: unit
        ref: "apps/desktop/src/store/tableSlice.test.ts#showChapter thunk (FEED-06, Phase 2 D-13)"
        status: pass
    human_judgment: false
  - id: D3
    description: "The rail and the list: newest first, badge, dates, the session being read, empty, loading, error with retry; choosing, failing and going back to the current one"
    requirement: "FEED-06"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/chapters/ChapterList.test.tsx"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/routes/TableScreen.test.tsx#TableScreen reading any session (FEED-06, Phase 2 D-13)"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check of Task 1: the author goes through three sessions on her own screen"
  - id: D4
    description: "The list opens under a resting mouse without taking the focus, at once by click, touch and keyboard, and swallows the first click outside"
    requirement: "FEED-06"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/chapters/ChapterRail.test.tsx"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check of Task 2, and the author asked to observe the swallowed click in the UAT"
  - id: D5
    description: "The GM changes any title (no event, revision +1, pushed to all); a player gets 403; a late read never undoes it"
    requirement: "FEED-06"
    verification:
      - kind: integration
        ref: "apps/server/test/chapters.test.ts#PATCH /chapters/:number (Phase 2 D-14, D-35)"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/chapters/ChapterTitleDialog.test.tsx"
        status: pass
    human_judgment: false
  - id: D6
    description: "The GM opens the next session from the list; with one open, D4 warns that it closes for good"
    requirement: "FEED-06"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/chapters/OpenChapterDialog.test.tsx#OpenChapterDialog with a session open (D4, Phase 2 D-16)"
        status: pass
    human_judgment: false
  - id: D7
    description: "A 60-character title stays in 2 lines with an ellipsis, the pencil visible and the badge below"
    verification: []
    human_judgment: true
    rationale: "Layout: jsdom has none. Measured once in Edge; the plan asks the author to look"

duration: 34min
completed: 2026-12-22
status: complete
---

# Phase 2 Plan 07: A lista de sessões Summary

**A 56px rail opens a list of sessions over the feed (resting mouse, click, touch or keyboard); any session is read from its first line through a page read filtered per seat, and the GM renames sessions and opens the next one from the same list.**

## Performance

- **Duration:** 34 min
- **Started:** 2026-12-22T15:01:28Z
- **Completed:** 2026-12-22T15:35Z
- **Tasks:** 3
- **Files:** 38 changed (2933 insertions, 156 deletions)
- **Tests:** 998 passing in 74 files (868 in 71 before the plan): core 247, server 179, desktop 572

## Accomplishments

- `chapterPage` reads through `readVisible`, and both of its forms are in the leak matrix.
- The client asks for one session at a time. Only the last request counts: an older answer for the same session could lack a message that was dropped meanwhile.
- `showChapter` replaced the snapshot read for a session with nothing loaded, in `services/sync.ts` and `services/socket.ts`.
- Each sentence of the rail's backstop truth has its own test with fake timers.
- The GM's footer and pencils, D4 with a session open, and D5.

## Task Commits

1. **Task 1 (tracer): a player rereads Sessão 1 and goes back** - `3cde955` (feat)
2. **Task 2 RED** - `a8e9a56` (test)
3. **Task 2 GREEN: the list opens under a resting mouse** - `0cc741c` (feat)
4. **Task 3 RED** - `0066044` (test)
5. **Task 3 GREEN: titles, and the next session from the list** - `19af770` (feat)
6. **Test of the layer's guard** - `0db0351` (test), corrected by `72c1827` (fix): the first version did not fail without the guard. Radix already waits for the click with the main button, so the guard matters only for the others, and the test now uses the right button.

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A second snapshot took the reader off the chosen session**
- **Found during:** Task 1
- **Issue:** `applySnapshot` always lands on the current session. The table is read twice when it opens (thunk and socket), so a slow second answer would undo a choice just made.
- **Fix:** a closed session the person chose stays, if the snapshot says it closed at the same moment. `openTable` starts from nothing when the table is opened again on an old session, so D-13 still holds.
- **Commit:** 3cde955

**2. [Rule 1 - Bug] A catch-up event could hide a gap in a page just read**
- **Found during:** Task 1
- **Issue:** a session page does not move the sync cursor, so a catch-up could bring an event from before the window and draw it right above it.
- **Fix:** a window with more before it ignores what comes from before its first row; that belongs to its own page (02-08).
- **Commit:** 3cde955

**3. [Rule 1 - Bug] A player could ask for the next session twice**
- **Found during:** Task 1
- **Issue:** the request was tied to the session on screen. With the list, a player could ask from Sessão 2 and again from Sessão 1, about the same closing.
- **Fix:** `storyNotice` ties it to the last closed session.
- **Commit:** 3cde955

**4. [Rule 2 - Missing functionality] The GM who opens the next session from an old one goes to the new one**
- **Found during:** Task 3
- **Issue:** the UI-SPEC says that D4's success switches the feed, but the rule "whoever reads an old one stays" would keep the GM there.
- **Fix:** `openNextChapter` shows the session it opened.
- **Commit:** 19af770

### Differences from the plan's text

- **The layer covers the whole window**, not only the area right of the rail: otherwise a click on "Minhas mesas", above the rail, would close the list and leave the table. While the list is open the rail is `z-30`, above the layer.
- **The layer closes the list on the click**, not on the pointer down. Removing it at the press would let the rest of that click reach what is below.
- **A click on the button while the mouse holds the list open keeps it open** (the UI-SPEC does not cover this case). Closing would punish whoever clicks a moment after the 300 ms. The second click closes.
- **"Reabrir Sessão {n}" is above "Abrir Sessão {n+1}"** in the footer, so its error shows above both buttons and "Abrir" never changes place.
- **The timers sit on one element that holds the rail and the list**, instead of one pair of handlers on each.
- **No automatic retry every 3 s** for a session that failed to load: the feed now has the error and "Tentar de novo", and a new connection asks again. Two tests of 02-02 and 02-05 changed for this.
- `pageQuerySchema` is already in core with `from`; 02-08 adds `before` and `after`.
- `OpenChapterDialog` lost its `number` prop: it reads the sessions when it opens and does not change after that.
- Files outside the plan's list: `services/sync.ts`, `services/socket.ts` and their tests (the plan asks for the replacement but does not list them), and `ReopenButton.tsx` (`className`). `leak.test.ts` did not change: the matrix comes from `READ_PATHS`.
- The Work vault's `Utils/` has nothing for hover or popovers, so nothing was copied from it.

**Total deviations:** 4 auto-fixed (3 bugs, 1 missing functionality). **Impact:** no scope added, no dependency added.

## TDD Gate Compliance

- Task 2: RED `a8e9a56` (11 of 25 tests failing), GREEN `0cc741c`. The other 14 passed at once because Task 1 had already built click, touch, keyboard and Esc.
- Task 2's sentence about dialogs was tested in Task 3, when the first dialogs opened from the list came to exist.
- Task 3: RED `0066044` (30 tests failing and one file that could not load), GREEN `19af770`. The test "a new title is not undone by a late answer" passed in RED: the revision rule is from 02-01. It stays as proof.

## Mutation check

Twenty-one changes were made in the source one at a time, tested and reverted. Twenty made a test fail. The other one was the layer's guard (commit 6 above), which now fails too.

## Browser check

Real Edge (headless) with the local Worker, GM and player on screen: 60 checks passed, at 1280, 400 and 360px. They cover the opening at the first and at the last line, the feed's width and `scrollTop` with the list open, crossing and resting on the rail while typing, the swallowed clicks (composer, "Enviar", "Minhas mesas"), touch, Tab order, the title arriving live, D4, D5, many sessions with the fixed footer, and the return to the table. In 1280px, a 60-character title took 2 lines (40px) with an ellipsis, the pencil stayed inside the 280px and the badge went below. No console error.

## Tracer gate

The `<verify>` of Task 1 passed in full right before its commit. As in 02-01 to 02-06, there was no stop: `human_verify_mode` is `end-of-phase`.

## Not verified (pending for the author)

- **Task 1:** with three sessions, the list opens over the feed; "Sessão 1" opens on its first line, the notice offers "Ir para a Sessão 3", and that button goes back to the end of the current one.
- **Task 2:** crossing the left edge fast does not open the list; resting on it opens it while you keep typing in the composer.
- **Task 3:** with a 60-character title, the row stays in 2 lines with an ellipsis and the pencil visible.
- **UAT (author's request in the UI-SPEC):** whether the swallowed click bothers in practice.

The browser check went through the first three paths, but nobody has judged how they look and feel. It ran in Edge, not in the installed app (WebView2).

## Known Limits

- A session with more than 50 rows shows only the first 50 (or the last 50, if open) until 02-08. If it was opened at its beginning and the GM reopens it, new messages wait and are not drawn, not even the reader's own. Choosing it again in the list opens it at its end.
- The selected row and the badge share the same background (`#262626`, UI-SPEC); the badge has a border so it does not disappear.
- The new app needs the new server.

## Known Stubs

None.

## Issues Encountered

None besides the deviations.

## Verification Results

- `npm run typecheck`, `npm run lint`, `npm run build`: exit 0
- `npx vitest run`: 74 files, 998 tests passed
- `npm run smoke:local`: exit 0. It does not read an old session or change a title.

## User Setup Required

None.

## Next Phase Readiness

- Ready for 02-08: `chapterPage` and `feedPage` (TableRoom) take the page's direction, `pageQuerySchema` is strict, `appended` already leaves what comes from before a window to its own page, and events of a window that does not reach the end wait in `pending`.
- FEED-06 stays Pending until 02-08 and ACCS-06 until 02-15.
- Nothing was pushed or deployed.

## Self-Check: PASSED

- The seven created files exist.
- Commits 3cde955, a8e9a56, 0cc741c, 0066044, 19af770, 0db0351 and 72c1827 are on master.
