---
phase: 02-feed-completo-e-segredos-por-assento
plan: 03
subsystem: feed
tags: [conversation, ooc, tabs, drafts, bidi, normalization, react, redux-toolkit, durable-objects, zod]

requires:
  - phase: 02-02
    provides: "fanOutEvents and readVisible (per-seat filters), Snapshot.conversation window, FeedState.conversation, postMessage channel story"
provides:
  - "Core: event type ooc, action post:ooc, postMessage as a union by channel (story | conversation), postedEventType"
  - "Core: normalizeText drops control and bidi characters; normalizeName drops invisible ones and refuses a name with nothing visible (IN-01)"
  - "TableRoom.postMessage stores a Conversa message with no chapter, with or without an open session"
  - "Desktop: TableColumn (tabs Conversa (OOC) and Participantes), ConversationPanel, ConversationComposer"
  - "Desktop: composerSlice with one draft per table and channel (text, pending id, send state) and the last tab per table"
  - "Desktop: useMessageSender, useFeedScroll, useNow, useMediaQuery, MessageHeader, SendError, MessageCounter shared by the story and the Conversa"
  - "Test helpers: postConversation (server), stubNarrowWindow (desktop)"
affects: [02-04, 02-05, 02-06, 02-07, 02-12, 02-13]

actuals:
  tokens: 32965
  tasks: 2
  commits: 3

tech-stack:
  added: []
  patterns:
    - "A composer is a thin form over useMessageSender; drafts and send state live in the store and survive an unmount"
    - "Every list that follows its end uses useFeedScroll"
    - "A person's name on the table screen is drawn inside <bdi>; strings that start with a name hold only the part after it"
    - "The column is mounted only where it is visible (aside at 1024px and up, Sheet below)"

key-files:
  created:
    - apps/server/test/conversation.test.ts
    - apps/desktop/src/components/ui/tabs.tsx
    - apps/desktop/src/features/table/TableColumn.tsx
    - apps/desktop/src/features/conversation/{ConversationPanel,ConversationItem,ConversationComposer,ConversationName}.tsx
    - apps/desktop/src/features/composer/{useMessageSender.ts,MessageCounter.tsx,SendError.tsx}
    - apps/desktop/src/features/feed/{useFeedScroll.ts,useNow.ts,MessageHeader.tsx}
    - apps/desktop/src/lib/useMediaQuery.ts
    - apps/desktop/src/test/window.ts
  modified:
    - packages/core/src/{events,messages,seats,text}.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/desktop/src/store/composerSlice.ts
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/features/composer/Composer.tsx
    - apps/desktop/src/features/feed/{FeedList,FeedItem,MessageItem,SystemLine}.tsx
    - apps/desktop/src/features/feed/rows.ts
    - apps/desktop/src/features/participants/{ParticipantRow,ParticipantsPanel}.tsx
    - apps/desktop/src/routes/TableScreen.tsx
    - apps/desktop/src/strings.ts

key-decisions:
  - "The send state (sending, failed) lives in the store with the draft, so a failure is still shown after a tab switch or a closed Sheet"
  - "The column is mounted by useMediaQuery, not hidden with CSS: a display:none list cannot open at its end, and two copies would compete for the same draft"
  - "After a send the focus returns to the box only if the person did not move to the other composer"
  - "normalizeText trims after removing characters, so normalizing twice gives the same text"
  - "A name made only of invisible characters becomes empty and the schema refuses it"

patterns-established:
  - "Narrow-window tests call stubNarrowWindow(); without it jsdom reads as a wide window"

requirements-completed: []

coverage:
  - id: D1
    description: "Both roles post to the Conversa with no open session and with one; the event has no chapter; a retry with the same clientCmdId stores one row"
    requirement: "FEED-03"
    verification:
      - kind: integration
        ref: "apps/server/test/conversation.test.ts"
        status: pass
      - kind: unit
        ref: "packages/core/test/messages.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "The Conversa shows live beside the story, and neither channel shows the other's messages"
    requirement: "FEED-03"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/conversation/ConversationPanel.test.tsx#the two channels never mix (FEED-03, D-34)"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check: two local windows, no open session; the player writes in the Conversa, the GM sees it live on the right, the story stays empty and 'Ana entrou na mesa.' is in the Conversa"
  - id: D3
    description: "A failed send keeps the text and retries with the same id; the draft and the failure survive a switch to Participantes and back"
    requirement: "FEED-03"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/conversation/ConversationComposer.test.tsx"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/table/TableColumn.test.tsx"
        status: pass
    human_judgment: false
  - id: D4
    description: "Below 1024px two header buttons open the same Sheet, each on its own tab, and the draft survives closing it"
    requirement: "FEED-03"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/routes/TableScreen.test.tsx"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check: the two buttons below 1024px, the draft after closing and opening the Sheet, and a 300-character URL without horizontal scroll in the 320px column"
  - id: D5
    description: "Control, bidi and invisible characters cannot hide or reverse a message or a name; joined emoji stay whole"
    verification:
      - kind: unit
        ref: "packages/core/test/text.test.ts"
        status: pass
      - kind: unit
        ref: "packages/core/test/commands.test.ts"
        status: pass
    human_judgment: false

duration: 12min
completed: 2026-12-22
status: complete
---

# Phase 2 Plan 03: Conversa (OOC) ao lado da história Summary

**The table now talks out of character in a 320px column beside the story, with or without an open session: `ooc` events with no chapter go through the same per-seat filters, drafts live in the store, and names and messages lose the characters that could hide or reverse text.**

## Performance

- **Duration:** 12 min (to the last task commit)
- **Started:** 2026-12-22T12:42:45Z
- **Completed:** 2026-12-22T12:54:43Z
- **Tasks:** 2
- **Files modified:** 48 (1935 insertions, 402 deletions)

## Accomplishments

- Anyone at the table writes in "Conversa (OOC)" at any moment. "criou a mesa" and "entrou na mesa" now show there and never in the story.
- The Conversa and the story share the sending rules (`useMessageSender`) and the follow-the-end scroll (`useFeedScroll`).
- What a person was typing survives a tab switch, a closed Sheet and a change of window width.
- Below 1024px the same column opens in a Sheet, from two header buttons.
- IN-01 is closed for messages, for names saved from now on, and for how names are drawn on the table screen.

## Task Commits

1. **Task 1 (tracer): the table talks in the Conversa** - `c9a25f7` (feat)
2. **Task 2: narrow window and text without hidden characters**
   - `ca88faa` test(02-03): failing tests (RED)
   - `f42f83c` feat(02-03): implementation (GREEN)

## Decisions Made

- **Send state in the store.** The plan listed only `draftChanged`, `sendStarted`, `sendSucceeded` and `tabChosen`. `sendFailed` and `sendState` were added: with local state, a send that failed while "Participantes" was open would leave no error on the way back.
- **Mounted, not hidden.** `useMediaQuery` decides whether the column sits in the aside or in the Sheet. The vault's `Utils/` had nothing to reuse for it.
- **Focus.** A slow answer does not pull the focus out of the other composer.
- **`normalizeName` order.** Invisible characters go before the whitespace step, because `\s` also matches U+FEFF and would turn it into a space in the middle of the name.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Failure state kept with the draft**
- **Found during:** Task 1
- **Issue:** a failed send could go unnoticed after a tab switch (see Decisions).
- **Fix:** `sendState` in the draft and the `sendFailed` action, both tested.
- **Committed in:** c9a25f7

**2. [Rule 3 - Blocking] Files outside the plan's list**
- **Found during:** Tasks 1 and 2
- **Issue:** sharing the header, the error, the clock and the media query needed their own files.
- **Fix:** added `SendError.tsx`, `MessageHeader.tsx`, `useNow.ts`, `useMediaQuery.ts`, `ConversationName.tsx` and `test/window.ts`.
- **Committed in:** c9a25f7, f42f83c

---

**Total deviations:** 2 auto-fixed (1 missing critical, 1 blocking)
**Impact on plan:** none on scope. No dependency was added: `tabs.tsx` uses the `radix-ui` package already installed.

## TDD Gate Compliance

- Task 1 is the tracer and is not marked `tdd`; its desktop tests were written after the code, in the same commit.
- Task 2: RED `ca88faa` (22 core and 10 desktop cases failing) then GREEN `f42f83c`.
- One assertion in `TableColumn.test.tsx` changed in the GREEN commit: the tab's text is now "Conversa (OOC)", with a real space, where the test expected "Conversa(OOC)".

## Issues Encountered

- Tracer gate: same rule as 02-01 and 02-02 (`human_verify_mode: end-of-phase`). The tracer's `<verify>` passed just before its commit; after the commit it was covered by the full suite run at the end of Task 2, not by a separate run before Task 2 started. Its `<human-check>` waits for the end-of-phase UAT (coverage D2).

## Known Limits

- Names on the join screen, in "Minhas mesas" and in the name dialog are not inside `<bdi>`; they were outside the plan's list.
- Names already stored are not rewritten. `normalizeName` runs when a name is sent.
- With a 32-letter name of wide letters, the time goes to its own line and starts with "·". Nothing is cut.

## Verification Results

- `npx vitest run`: 63 files, 610 tests passed (58 files and 536 tests before this plan)
- `npm run typecheck`, `npm run lint`, `npm run build`: exit 0
- `npm run smoke:local`: exit 0. It does not post to the Conversa yet.
- Real browser (headless Edge, local Worker, GM on screen and a player posting through the API) at 1280, 900 and 400px: messages arrived live, the list opened and stayed at its end, a 320-character URL caused no horizontal overflow in the column or in the Sheet, and the Sheet closed when the window became wide.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Ready for 02-04 (whispers). The Conversa composer posts only `table` messages; the per-seat filter already covers its page and its live events.
- FEED-03 stays Pending until 02-12 (unread notice of D-06).
- Nothing was pushed or deployed.

---
*Phase: 02-feed-completo-e-segredos-por-assento*
*Completed: 2026-12-22*

## Self-Check: PASSED

Created files found on disk; commits c9a25f7, ca88faa and f42f83c found in git log.
