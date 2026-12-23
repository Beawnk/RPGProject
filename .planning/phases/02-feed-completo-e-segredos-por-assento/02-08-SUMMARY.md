---
phase: 02-feed-completo-e-segredos-por-assento
plan: 08
subsystem: feed
tags: [pagination, cursor, scroll-anchor, resize-observer, durable-objects, redux-toolkit, zod]

requires:
  - phase: 02-02
    provides: "readVisible, FeedPage windows, FeedState and pending (core sync.ts), leak matrix"
  - phase: 02-07
    provides: "chapterPage, pageQuerySchema, showChapter, openedFrom, useFeedScroll with initial start"
provides:
  - "GET /chapters/:number/events?before= and ?after=; GET /conversation/events?before= (TableRoom.conversationPage)"
  - "Core: applyOlderPage, applyNewerPage, pageCursor, PageDirection; pageQuerySchema with before and after"
  - "Desktop: loadPage thunk, table.paging and pageRequests, getConversationPage"
  - "useFeedPaging (trigger, reading anchor, retry) and PageEdge, shared by the story and the Conversa"
  - "useFeedScroll: reachesEnd, resumeGlide; scroll.ts: PAGE_EDGE_PX, isNearEdge, anchoredScrollTop"
  - "Test helper test/listLayout.ts: message lists with a height in jsdom"
affects: [02-09, 02-10, 02-12, 02-14, 02-15, 02-16]

actuals:
  tokens: 26127
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "A page belongs to the window it was asked for: when that window starts or ends elsewhere, the answer is dropped"
    - "Rows carry data-feed-row; the anchor is the first message in sight, never a day divider (it moves between pages)"
    - "useFeedPaging is called after useFeedScroll, so a decision to go to the end always wins over the anchor"

key-files:
  created:
    - apps/desktop/src/features/feed/useFeedPaging.ts
    - apps/desktop/src/features/feed/PageEdge.tsx
    - apps/desktop/src/test/listLayout.ts
  modified:
    - packages/core/src/sync.ts
    - packages/core/test/sync.test.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/src/http/routes/{chapters,tables}.ts
    - apps/server/test/{helpers,chapters.test,conversation.test,unknown-table.test}.ts
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/store/{tableSlice,tableSlice.test}.ts
    - apps/desktop/src/features/feed/{useFeedScroll.ts,scroll.ts,scroll.test.ts,FeedList.tsx,FeedList.test.tsx}
    - apps/desktop/src/features/conversation/{ConversationPanel,ConversationPanel.test}.tsx
    - apps/desktop/src/strings.ts

key-decisions:
  - "loadPage is the only way to grow a window; takeFeed drops the request of an edge whose cursor changed, so a late page never hides a gap"
  - "Only hasMore on the side a page grows to is information; on the cursor's own side the server always answers true"
  - "While a window does not reach its end, a new last row is a page and not news: no follow, no 'Novas mensagens', even for the reader's own message"
  - "The next page is asked for on scroll, after each page and when the list changes size, so a short list or a maximized window never gets stuck"
  - "A page that enters during the glide of 'Novas mensagens' keeps the line in place and starts the glide again towards the new end"

patterns-established:
  - "Rate-limited routes with a seq cursor: seqQuerySchema at the edge, feedPage in the room, one entry per query form in READ_PATHS"
  - "Browser checks run Edge with --inprivate --disable-extensions --disable-sync and confirm the test page is the only tab"

requirements-completed: [FEED-06]

coverage:
  - id: D1
    description: "Pages of 50 visible rows before and after a seq: none at 50, one row at 51, hidden rows never counted, every visible row once walking up and down"
    requirement: "FEED-06"
    verification:
      - kind: integration
        ref: "apps/server/test/chapters.test.ts#GET /chapters/:number/events (FEED-06, Phase 2 D-13)"
        status: pass
      - kind: integration
        ref: "apps/server/test/conversation.test.ts#GET /conversation/events?before= (FEED-03, Phase 2 D-13)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The three new query forms are in the leak matrix and in the unknown-table list"
    requirement: "ACCS-06"
    verification:
      - kind: integration
        ref: "apps/server/test/leak.test.ts#whisper leak matrix (ACCS-06, Phase 2 D-26)"
        status: pass
      - kind: integration
        ref: "apps/server/test/unknown-table.test.ts#answers table_not_found on every authenticated table route and writes nothing"
        status: pass
    human_judgment: false
  - id: D3
    description: "Scrolling up loads the 50 messages before while the line being read stays in place, also during the glide of 'Novas mensagens'"
    requirement: "FEED-06"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/feed/FeedList.test.tsx#FeedList older messages (UI-SPEC Paginação)"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check: the author scrolls up a session of about 200 messages. Headless Edge measured 0px of movement; nobody judged how it feels, and WebView2 was not run"
  - id: D4
    description: "A closed session is read from its first to its last message; live messages wait for the last page and follow it, each once"
    requirement: "FEED-06"
    verification:
      - kind: unit
        ref: "packages/core/test/sync.test.ts#newer pages of a session read from its beginning (Phase 2 D-13)"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/feed/FeedList.test.tsx#FeedList next messages of an old session (UI-SPEC Paginação)"
        status: pass
    human_judgment: false
  - id: D5
    description: "The Conversa loads older pages with the same rules, back to '{nome} criou a mesa.'"
    requirement: "FEED-03"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/conversation/ConversationPanel.test.tsx#older messages of the Conversa (UI-SPEC Paginação)"
        status: pass
    human_judgment: false
  - id: D6
    description: "A failure at an edge keeps what was loaded and waits for 'Tentar de novo'; a list shorter than the screen, or a window that grew, asks by itself"
    requirement: "FEED-06"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/feed/FeedList.test.tsx#a window shorter than the screen"
        status: pass
      - kind: unit
        ref: "apps/desktop/src/store/tableSlice.test.ts#loadPage thunk (Phase 2 D-13, UI-SPEC Paginação)"
        status: pass
    human_judgment: false

duration: 45min
completed: 2026-12-22
status: complete
---

# Phase 2 Plan 08: Conversas longas Summary

**Cursor paging in both lists: the room answers the 50 visible rows before or after a seq, and one hook (`useFeedPaging`) asks for them within 200px of an edge and keeps the message being read at the same pixel.**

## Performance

- **Duration:** about 45 min of work, with a pause in between (API usage limit)
- **Started:** 2026-12-22T15:44Z
- **Completed:** 2026-12-22T18:10Z
- **Tasks:** 2
- **Files:** 23 changed (1838 insertions, 55 deletions)
- **Tests:** 1081 passing in 74 files (998 before the plan): core 266, server 200, desktop 615

## Accomplishments

- A session or a Conversa of any length can be read from its first to its last message, 50 at a time.
- The reading position is ours, not the browser's: the first message in sight goes back to its offset after every change above it, and `overflow-anchor` is off.
- A page that arrives late (other table, other session, or a window replaced by a reload) is dropped. It would leave a gap that nobody could see.
- `hasMore` speaks only of visible rows, in the three new query forms.

## Task Commits

1. **Task 1 (tracer): scrolling up loads the 50 messages before, in place** - `3a435a4` (feat)
2. **Task 2 RED** - `533bd5a` (test)
3. **Task 2 GREEN: an old session read to its end, and the whole Conversa** - `ba7a831` (feat)
4. **A comment line that was too long** - `f270d7a` (docs)

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A next page would have thrown the reader to its end**
- **Found during:** Task 2
- **Issue:** `useFeedScroll` treats every new last row as a new message. Within 80px of the end, or when the page ended with the reader's own message, it would have jumped over the 50 messages just loaded; further up it would have offered "Novas mensagens" for old ones.
- **Fix:** `reachesEnd`: while the window has more after it, a new last row changes neither the position nor the button.
- **Commit:** ba7a831

**2. [Rule 2 - Missing functionality] A window that grows could get stuck**
- **Found during:** Task 2
- **Issue:** when maximizing makes the whole list fit, there is no scroll event and nothing to scroll, so the next page could never be asked for.
- **Fix:** a `ResizeObserver` on the list asks again.
- **Commit:** ba7a831

**3. [Rule 2 - Missing functionality] The focus after "Tentar de novo"**
- **Found during:** Tasks 1 and 2
- **Issue:** the button goes away with the click and the focus would be lost.
- **Fix:** the focus goes to the list. For that the Conversa's list got `tabIndex={0}`, so it is now a stop of the Tab key and can be scrolled with the keyboard.
- **Commits:** 3a435a4, ba7a831

### Differences from the plan's text

- `pageCursor` is an extra export of core: what to ask next is a rule, and the thunk and its condition both use it.
- `table.pageRequests` holds the request of each edge, besides the `paging` of the plan.
- The conversation route takes a missing or bad `before` as 400, like `GET /events?after=`. An unknown extra parameter is ignored there; the chapter route is strict.
- `test/listLayout.ts` is not in the plan's file list; both test files use it.
- `leak.test.ts` did not change: the matrix comes from `READ_PATHS`.
- The Work vault has a `usePagination` for Vue, by page number. It does not fit a cursor, so nothing was copied.

**Total deviations:** 3 auto-fixed (1 bug, 2 missing functionality). **Impact:** no scope added, no dependency added.

## TDD Gate Compliance

- Task 2: RED `533bd5a` (6 core, 20 server and 18 desktop tests failing), GREEN `ba7a831`.
- A few new tests passed already in RED, because Task 1 had built that part: older pages of the Conversa in core, "scrolling up from the first line asks for nothing" and "a failure is of that side only". They stay as proof.
- GREEN also has tests written after the code, for gaps found by the mutation check below.

## Mutation check

Changes were made in the source one at a time, tested and reverted. Eight of them survived at first:

- One was a mistake of mine (it changed nothing).
- One showed code without a purpose (a guard against asking during the glide), which was removed.
- The other six were gaps in the tests. Now each of those changes makes a test fail.

## Browser check

Headless Edge with the local Worker, 201 messages in a session and 120 in the Conversa: 28 checks, passed in two full runs in a row. Frame by frame, the line being read moved 0px in the story (up and down) and in the Conversa. It also covers a mouse wheel that never stops, the glide with a page on its way, both errors, a 9000px window and 400px.

**An inconsistency found there, and its cause.** In earlier runs the error at the end of the list, at 400px, came up to 10 s late, and "growing the window asks for more" failed in two runs. The app was not at fault: Edge had signed the test profile in with the Windows account and synced the extensions, whose welcome tabs put the test page in the background. A background tab draws no frames, and without frames there are no `scroll` or resize events. In a private window, without extensions or sync and with one tab, there was no pause in the frames and the event came 3 ms after the scroll. The test profiles were deleted.

## Tracer gate

The `<verify>` of Task 1 passed in full right before its commit. As in 02-01 to 02-07, there was no stop: `human_verify_mode` is `end-of-phase`.

## Not verified (pending for the author)

- **Task 1 (human-check):** in a session with about 200 messages, scrolling up loads the older ones and the line being read stays in place.
- WebView2 (the installed app) was not run, only Edge.
- About 1,000 messages rendered at once: the plan leaves it to the UAT of 02-16.
- Screen readers: the lists are live regions, so a reader might announce a whole page of old messages when it enters. Nobody listened to it.

## Known Limits

- Someone in the middle of an old session that the GM reopened does not see new messages, not even their own, until the last page loads. This is what the plan asks for; worth looking at in the UAT.
- The new app needs the new server.

## Known Stubs

None.

## Issues Encountered

- `npx vitest run` can fail in a rate-limit test when the suite crosses the turn of a minute. It happened before this plan's changes too. Cause and way out in `deferred-items.md`; not fixed here.

## Verification Results

- `npm run typecheck`, `npm run lint`, `npm run build`: exit 0
- `npx vitest run`: 74 files, 1081 tests passed
- `npm run smoke:local`: exit 0. It does not read pages.

## User Setup Required

None.

## Next Phase Readiness

- Ready for 02-09. For the edits of Pitfall 4, both page routes go through `feedPage` and the older and newer merges through `mergeEvents`.
- FEED-06 is complete (the "several days" part is observed in the UAT of 02-16). FEED-03 and ACCS-06 stay Pending.
- Nothing was pushed or deployed.

## Self-Check: PASSED

- The three created files exist.
- Commits 3a435a4, 533bd5a, ba7a831 and f270d7a are on master.
