---
phase: 02-feed-completo-e-segredos-por-assento
plan: 12
subsystem: feed
tags: [unread, read-cursor, conversation, ooc, privacy, leak-test, focus, durable-objects, zod]

requires:
  - phase: 02-01
    provides: "read_cursors table (migration v4)"
  - phase: 02-03
    provides: "The Conversa in its column or Sheet, useMediaQuery, useFeedScroll shared by the two lists"
  - phase: 02-05
    provides: "Sync cursor (syncedThrough), catch-up pages and reloads"
provides:
  - "POST /api/tables/:tableId/read-cursor and TableRoom.markRead; rate bucket cursor:"
  - "conversationCursor and conversationUnread in the snapshot and in every catch-up page"
  - "Core unread.ts: countUnread, unreadTotal, unreadLabel, takeServerCount, readThrough, seqToRead"
  - "Desktop: UnreadPill, useConversationRead, useConversationUnread, markConversationRead"
  - "test/window.ts: stubWindowFocus"
affects: [02-13, 02-14, 02-15, 02-16, phase-7]

actuals:
  tokens: 21855
  tasks: 2
  commits: 3

tech-stack:
  added: []
  patterns:
    - "A canary for a number: a cursor nobody's seq can equal, below the end of the log, searched in raw bodies and frames"
    - "What only one seat may know goes in the answers to that seat and is never broadcast"
    - "Being on the screen is a prop (`shown`), because a closing Sheet is still mounted"

key-files:
  created:
    - packages/core/src/unread.ts
    - packages/core/test/unread.test.ts
    - apps/desktop/src/features/conversation/UnreadPill.tsx
    - apps/desktop/src/features/conversation/useConversationRead.ts
  modified:
    - packages/core/src/{limits,events,sync,index}.ts
    - packages/core/test/{events,sync}.test.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/src/http/ratelimit.ts
    - apps/server/src/http/routes/tables.ts
    - apps/server/test/{helpers,conversation.test,catchup.test,leak.test,cors.test,unknown-table.test}.ts
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/store/{tableSlice,tableSlice.test,composerSlice}.ts
    - apps/desktop/src/features/conversation/{ConversationPanel.tsx,ConversationPanel.test.tsx,ConversationName.tsx}
    - apps/desktop/src/features/table/{TableColumn,TableColumn.test}.tsx
    - apps/desktop/src/routes/{TableScreen,TableScreen.test}.tsx
    - apps/desktop/src/test/{fixtures,window}.ts
    - apps/desktop/src/strings.ts

key-decisions:
  - "The seq marked as read never passes the sync cursor: while a drop is being recovered, a live message can be on screen before older ones that nobody saw yet"
  - "When this client has read further than the cursor a server count was made with, it keeps its own count, so a slow or failed request never brings the pill back"
  - "A request is made only when somebody else's message is unread: my own messages and system lines cost no write"
  - "From 10 on the accessible name says '9+ mensagens novas', the same text as the pill, because the server stops counting at 10"

patterns-established:
  - "Whether the end of the Conversa is on screen lives in composer.conversationEndShown, and useConversationUnread(tableId) is the only source of the pill"

requirements-completed: [FEED-03]

coverage:
  - id: D1
    description: "Whoever is in 'Participantes' sees how many Conversa messages are new: none, 1 to 9, 9+, with the accessible names"
    requirement: "FEED-03"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/table/TableColumn.test.tsx#shows what is new to whoever is in 'Participantes': none, 1, 9, then 9+"
        status: pass
      - kind: unit
        ref: "packages/core/test/unread.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "The server keeps one cursor per seat, forward only and never above the end of the log, and counts only visible messages of others, 10 at most"
    requirement: "FEED-03"
    verification:
      - kind: integration
        ref: "apps/server/test/conversation.test.ts#POST /read-cursor and the unread count (FEED-03, Phase 2 D-29)"
        status: pass
      - kind: integration
        ref: "apps/server/test/catchup.test.ts#every page says how much of the Conversa is unread, counted to the end of the log (D-29)"
        status: pass
    human_judgment: false
  - id: D3
    description: "No other seat, the GM included, learns what a person has read"
    requirement: "FEED-03"
    verification:
      - kind: integration
        ref: "apps/server/test/leak.test.ts#Ana's cursor is in her own reads, and in nothing any other seat receives, the GM included"
        status: pass
    human_judgment: false
  - id: D4
    description: "Messages become read only with the list shown, the window visible and focused, and the reader within 80px of the end; requests are grouped by 2 s"
    requirement: "FEED-03"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/conversation/ConversationPanel.test.tsx#when the Conversa counts as read (FEED-03, UI-SPEC Não lidas)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Below 1024px the header button carries the pill, over the icon below 640px, and nothing is read while the Sheet is closed"
    requirement: "FEED-03"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/routes/TableScreen.test.tsx#TableScreen: what is new in the Conversa (FEED-03, UI-SPEC Não lidas)"
        status: pass
    human_judgment: false
  - id: D6
    description: "The installed app may send its cursor: POST passes the CORS preflight from http://tauri.localhost"
    requirement: "FEED-03"
    verification:
      - kind: integration
        ref: "apps/server/test/cors.test.ts#lets the installed app send its read cursor (FEED-03, Phase 2 D-29)"
        status: pass
    human_judgment: false
  - id: D7
    description: "The GM writes three times, the player's tab says 3, opening it removes the pill, and it does not come back after a reload"
    requirement: "FEED-03"
    verification:
      - kind: manual_procedural
        ref: "Private contexts of headless Edge against the local Worker: 44 checks passed"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check of Task 1. A script did it; the author has not seen it, and WebView2 was not run"

duration: 20min
completed: 2026-12-23
status: complete
---

# Phase 2 Plan 12: Cursor de leitura e contador de não lidas da Conversa Summary

**The Conversa says how many messages are new, on its tab and on the header button, from a read cursor each seat keeps on the server and nobody else ever sees; the number goes away only when the person is really looking at the end of the list.**

## Performance

- **Duration:** about 20 min
- **Started:** 2026-12-23T06:14Z
- **Completed:** 2026-12-23T06:34Z
- **Tasks:** 2
- **Files:** 36 changed (1346 insertions, 31 deletions)
- **Tests:** 1397 passing in 82 files (1333 before the plan): core 352, server 241, desktop 804

## Accomplishments

- `POST /read-cursor`: moves forward only, answers 400 above the end of the log, writes nothing when there is nothing new, and has its own budget of 60 per minute.
- The count is made through `readVisible`, so a whisper between others is not even a number to a third player.
- The count is right after closing the app, after a drop, and when the unread messages are older than the loaded ones, because the server sends it.
- "Read" means the list is shown, the window is visible and focused, and the reader is within 80px of the end. Several messages make one request.
- At the end of the Conversa the pill never shows, even without focus; the messages stay unread until the focus returns.

## Task Commits

1. **Task 1 (tracer): the "1" reaches whoever is in "Participantes"** - `94b652b` (feat)
2. **Task 2 RED: when the Conversa counts as read** - `df0b87a` (test)
3. **Task 2 GREEN** - `90be5b1` (feat)

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A second snapshot could have brought another reading**
- **Found during:** Task 1, by an existing test (WR-01)
- **Issue:** the first version took the count of every snapshot, also of a late one that must change nothing in the feed.
- **Fix:** a snapshot's count is taken only when the snapshot itself is (no sync cursor yet). If the seat changed, the old cursor is dropped.
- **Files:** `tableSlice.ts`
- **Commit:** 94b652b

### Differences from the plan's text

- **Core has three more functions:** `takeServerCount`, `readThrough` and `seqToRead`. The rules of what the client holds are pure and tested there, and the slice only stores the result.
- **The accessible name from 10 on** is "Conversa (OOC), 9+ mensagens novas". The plan writes `{n}`, but nobody knows the exact number above 10.
- **`composerSlice.ts` was not in the plan's list.** The tab and the header button both need to know that the end of the list is on screen, so the store holds it.
- `ConversationPanel` and `TableColumn` have a required `shown` prop. Three other tests that render the panel had to pass it.
- `test/window.ts` has a new helper, `stubWindowFocus`.
- A cursor sent when the list leaves the screen covers more than leaving the table: also changing the tab and closing the Sheet.

**Total deviations:** 1 auto-fixed (bug). **Impact:** no scope added, no dependency added.

## TDD Gate Compliance

- Task 2: RED `df0b87a` (10 tests failing), GREEN `90be5b1`.
- Five of the new tests passed at once in RED, because Task 1 already read by scroll position and ignored failures and own messages. They are guards.
- The RED commit does not pass `npm run typecheck`: its tests use the `shown` prop, which GREEN adds.
- Task 1 is a tracer without `tdd`: its tests are in the same commit.

## Mutation check

Twenty-two changes were made in the source one at a time, tested and reverted. All 22 made tests fail. Among them: the count made with the GM's eyes, the cursor pushed to every socket, the reads answering with any seat's cursor, no limit at the end of the log, a cursor that moves back, focus or visibility ignored, and a live message counted twice.

How the cursor is proven private: Ana's cursor is a number that is no message's seq, and it is searched in every raw body and frame. It is in her three answers (positive control) and in nothing the GM, Bia, Caio or an outsider received, on any path of `READ_PATHS`.

## Browser check

Private windows of headless Edge with the local Worker: 44 checks passed in the last runs (7, 28 and 9 in three scripts). They cover the plan's human-check and:

- a reader above the end sees the pill and "Novas mensagens" together, and neither after going down;
- five messages: one request, about 2 s after the last;
- the page behind another tab: no pill, no request, the server still counts 2; back in front, one request;
- 900px and 500px: the pill in the header button, 20px high, inside the header, nothing overflows;
- the Sheet of 320px: "Conversa (OOC) 9+" and "Participantes · 1" fit beside the X;
- closing and opening the table: the count comes from the server.

In the first run four checks failed because of the script, not of the app. Two windows of headless Edge both say they have the focus, so three checks were redone with a second tab in front. The fourth was the script's own error on Edge's offline page.

The scripts are temporary and were not committed. They left tables named "Checagem de não lidas", "Checagem de foco" and "Checagem estreita" in the local development database.

## Tracer gate

The `<verify>` of Task 1 passed in full right before its commit, and its browser check right after. There was no stop: `human_verify_mode` is `end-of-phase`.

## Not verified (pending for the author)

- **Task 1 (human-check):** local, two windows: the player stays on "Participantes"; the GM writes three times in the Conversa; the tab shows "3"; opening it removes the pill, and it does not come back after reloading the page. A script did it; nobody judged how it looks and feels.
- **A visible window without focus** (two windows side by side) was tested only in jsdom. The browser check covered a hidden tab.
- WebView2 (the installed app) was not run, only Edge.
- Nobody listened with a screen reader.
- The count after a real network cut was not observed: catch-up is covered by server and store tests, and the browser check closed and opened the page. 02-16 observes real drops.

## Known Limits

- **Closing the app less than 2 s after reading** loses that last cursor: those messages count as new the next time. In a wide window the Conversa opens at its end and they clear at once.
- **The GM's pill also counts whispers between players in the Conversa**, because the GM receives them (D-01) and the plan asks for it. In the story those have their own neutral pill, in "Sussurros".
- Two windows of the same person do not talk to each other: the second one clears when it is looked at, or on its next catch-up.
- A failed request is not repeated by itself. The next message read sends the newer cursor.
- The new app needs the new server (the snapshot has two new fields). Deploy both together.

## Known Stubs

None.

## Threat Flags

None: the only new surface is the read-cursor route, which is in the plan's threat model. Its four mitigations are in place.

## Verification Results

- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run check:pins`: exit 0
- `npx vitest run`: 82 files, 1397 tests passed
- `npm run smoke:local`: exit 0. It does not send a read cursor.
- Prettier: every changed file passes.

## Issues Encountered

None. The rate-limit flake of `deferred-items.md` did not happen. The new test of the `cursor:` budget can have it too, because it also makes 61 requests.

## User Setup Required

None.

## Next Phase Readiness

- Ready for 02-13. If a seat moves to another device, its cursor goes along: it belongs to the seat, not to the device.
- Phase 7 has the base of its unread divider (`conversationCursor`). The divider was not built.
- FEED-03 is marked complete, as the plan allows; ACCS-06 stays Pending. If a UAT item of 02-16 finds a gap, FEED-03 goes back to Pending.
- Nothing was pushed or deployed.

## Self-Check: PASSED

- The created files exist.
- Commits 94b652b, df0b87a and 90be5b1 are on master.
