---
phase: 02-feed-completo-e-segredos-por-assento
plan: 10
subsystem: feed
tags: [edits, append-only, whisper, durable-objects, redux-toolkit, zod, focus]

requires:
  - phase: 02-04
    provides: "whisper audience, visibleTo, WhisperFrame, READ_PATHS and the leak matrix"
  - phase: 02-08
    provides: "feedPage with cursors, applyOlderPage/applyNewerPage, useFeedPaging anchor, test/listLayout.ts"
  - phase: 02-09
    provides: "buildFeedRows views, countUnseenWhispers, StoryTabs"
provides:
  - "Core edits.ts: editMessageSchema, EDITABLE_TYPES, editRefusal, isSameEdit, isEdit, dropOldEdits, applyEdits, CurrentEvent"
  - "Event type message.edited; error codes not_author (403) and chapter_closed (409)"
  - "Server: POST /api/tables/:tableId/messages/:seq/edits, TableRoom.editMessage, withLatestEdits in every page"
  - "Core sync.ts: edits follow their message (placeEdits) and wait in pending while it is not loaded"
  - "Desktop features/edit: EditBox, EditButton, EditedMark, MessageText, editing.ts; composer.editing; api editMessage"
  - "useFeedScroll option editing; useFeedPaging keeps the reading position on an edit above it"
  - "Tests: postEdit, editCanary in the leak scenarios, makeEdit, makeCurrentEvent, fakeListLayout with special heights"
affects: [02-11, 02-12, 02-14, 02-15, 02-16]

actuals:
  tokens: 37309
  tasks: 2
  commits: 3

tech-stack:
  added: []
  patterns:
    - "An edit is an event with the original's audience, recipients and chapter, copied by the INSERT ... SELECT itself"
    - "Pages count messages only; withLatestEdits adds the newest edit of each afterwards, so flags and cursors never see edits"
    - "Every window and pending keep one edit per message, the newest: a live client and a page of the server hold the same thing"
    - "The screen offers a command with the same core rule the room refuses it with (editRefusal)"

key-files:
  created:
    - packages/core/src/edits.ts
    - packages/core/test/edits.test.ts
    - apps/server/test/edits.test.ts
    - apps/desktop/src/features/edit/{EditBox,EditBox.test,EditButton,EditedMark,MessageText}.tsx
    - apps/desktop/src/features/edit/editing.ts
  modified:
    - packages/core/src/{errors,events,index,messages,sync}.ts
    - packages/core/test/{events,sync}.test.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/src/http/routes/tables.ts
    - apps/server/test/{helpers,leak.test,catchup.test,unknown-table.test}.ts
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/store/{composerSlice,composerSlice.test,tableSlice,tableSlice.test}.ts
    - apps/desktop/src/features/feed/{rows.ts,rows.test.ts,FeedItem.tsx,FeedItem.test.tsx,FeedList.tsx,MessageItem.tsx,MessageItem.test.tsx,useFeedScroll.ts,useFeedPaging.ts}
    - apps/desktop/src/features/conversation/{ConversationItem,ConversationPanel,ConversationPanel.test}.tsx
    - apps/desktop/src/features/whisper/WhisperFrame.test.tsx
    - apps/desktop/src/routes/{TableScreen,TableScreen.test}.tsx
    - apps/desktop/src/strings.ts
    - apps/desktop/src/test/{fixtures,listLayout}.ts

key-decisions:
  - "A repeated clientCmdId is a retry only for the same message and text (isSameEdit, the IN-03 rule); an id used by a message, an edit or a session is refused for anything else"
  - "An edit follows its message and never the end of a window; without the message it waits in pending, one per message, and is looked at again whenever something arrives"
  - "With an edit open in a list, somebody else's message never moves that list, not even from its end; 'Novas mensagens' shows instead"
  - "An open edit whose box is not on screen (another tab, a closed Sheet) gives way to a new one; on screen and changed, it keeps the focus"
  - "A page still on its way when the feed is reloaded is dropped and asked again: since edits exist, it can carry an old text"

patterns-established:
  - "Both lists draw a message's text through MessageText, which shows the box while it is edited"
  - "The box takes the focus only from its own pencil, so drawing it again never steals it"

# FEED-05 waits for the versions of 02-11 and ACCS-06 for 02-15: neither is complete here.
requirements-completed: []

coverage:
  - id: D1
    description: "The author edits narration, action, speech and Conversa; others, the GM included, get 403; a closed session 409 until it reopens; system lines and edits 400; a hidden message answers like a missing one; the original row does not change"
    requirement: "FEED-05"
    verification:
      - kind: integration
        ref: "apps/server/test/edits.test.ts#POST /messages/:seq/edits (FEED-05, Phase 2 D-09 to D-12)"
        status: pass
      - kind: unit
        ref: "packages/core/test/edits.test.ts#editRefusal (FEED-05, D-09, D-11)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The edit of a whisper reaches only who got the whisper and the GM: live, snapshot, pages and catch-up, also after hibernation"
    requirement: "ACCS-06"
    verification:
      - kind: integration
        ref: "apps/server/test/leak.test.ts#whisper leak matrix (ACCS-06, Phase 2 D-26)"
        status: pass
      - kind: integration
        ref: "apps/server/test/catchup.test.ts#brings the edits missed offline in seq order, and not the one of a hidden whisper (FEED-05)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Every page shows the text as it is now, and edits take no message's place"
    requirement: "FEED-05"
    verification:
      - kind: integration
        ref: "apps/server/test/edits.test.ts#edits in the pages (RESEARCH Pitfall 4)"
        status: pass
      - kind: unit
        ref: "packages/core/test/sync.test.ts#edits (FEED-05)"
        status: pass
    human_judgment: false
  - id: D4
    description: "The edit box: keys, limits, empty, offline, failure and retry, one at a time, focus, whisper outline, both lists"
    requirement: "FEED-05"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/edit/EditBox.test.tsx"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/conversation/ConversationPanel.test.tsx#edits in the Conversa (FEED-05, UI-SPEC Edição)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Two windows: a player edits an action and the other window changes the text in place, with 'editada' and without scrolling"
    requirement: "FEED-05"
    verification:
      - kind: manual_procedural
        ref: "Two private contexts of headless Edge against the local Worker: 24 checks passed"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check. A script did it; the author has not seen it, and WebView2 was not run"

duration: 24min
completed: 2026-12-22
status: complete
---

# Phase 2 Plan 10: Editar a própria mensagem, com marca Summary

**Authors fix their own messages in place: each edit is an append-only `message.edited` event that copies its audience and chapter from the original row, every page brings the newest text, and everybody who received the message sees "· editada".**

## Performance

- **Duration:** about 24 min
- **Started:** 2026-12-23T01:14Z
- **Completed:** 2026-12-23T01:38Z
- **Tasks:** 2
- **Files:** 45 changed (2371 insertions, 96 deletions)
- **Tests:** 1285 passing in 80 files (1184 before the plan): core 323, server 221, desktop 741

## Accomplishments

- `POST /messages/:seq/edits` takes only the text and the command id. Who reads the edit, its author and its chapter come from the original row, in the same SQL statement that stores it.
- The leak test edits every whisper with a second canary and looks for both in every frame and every read path.
- A page opened long after shows the current text, and 60 edits do not push a single message out of it.
- On the client an edit goes to its message wherever it is, or waits for the page that brings it.
- The box behaves like the composers, in the story and in the Conversa.

## Task Commits

1. **Task 1 (tracer): edit end to end, with the mark and the second canary** - `d6d2e78` (feat)
2. **Task 2 RED: the states of the box** - `a60d0a2` (test)
3. **Task 2 GREEN** - `a71a80d` (feat)

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The edit of a whisper would have counted as an unseen whisper**
- **Found during:** Task 1
- **Issue:** `countUnseenWhispers` (02-09) looked at every event, and an edit is always newer than the mark of what was seen.
- **Fix:** it leaves edits out.
- **Commit:** d6d2e78

**2. [Rule 1 - Bug] A page read before a reload could bring back an old text**
- **Found during:** Task 1
- **Issue:** a page on its way survived a reload of the feed when the window started at the same message. That was harmless while messages never changed.
- **Fix:** `snapshotLoaded` drops the pages on their way and they are asked again.
- **Files:** `tableSlice.ts` and its test (not in the plan's list)
- **Commit:** d6d2e78

**3. [Rule 1 - Bug] Esc in the box closed the whole Sheet on a narrow window**
- **Found during:** Task 2
- **Issue:** Radix listens to Esc before the box does.
- **Fix:** `TableScreen` leaves Esc to the box while the focus is in it.
- **Commit:** a71a80d

**4. [Rule 2 - Missing functionality] An edit above the line being read moved that line**
- **Found during:** Task 2
- **Issue:** `scrollTop` stayed the same, but a message above with another height pushes the text down.
- **Fix:** the anchor of `useFeedPaging` also counts edits. In the browser: 0px of movement with a 13-line edit above.
- **Commit:** a71a80d

### Differences from the plan's text

- **Idempotency follows IN-03** (c624e88), not only (seat, clientCmdId): the same id with another text or another message answers 400 `invalid_input`.
- **`applySnapshot` with a cursor** (d380ed9) brings no messages, so on a return visit the edits come by the catch-up. Nothing had to change for that.
- `composerSlice` has a fifth action, `editFailed`, and `editing` also has `sendState` and `failedWith`: without them there was no state for "Não foi possível salvar".
- Windows keep one edit per message too, not only `pending`, so a live client and a page of the server hold the same thing.
- The events of a page come in seq order with the edits among them, instead of at the end of the list. The cursors come from the messages, as asked.
- **"The scroll position does not move" while editing** was read literally: also at the end of the list, where new messages are normally followed. Worth a look in the UAT.
- While disconnected, the hint of the keys gives way to the composer's "Sem conexão. Seu texto fica guardado aqui." The UI-SPEC has no text for it.
- The box needed an accessible name the UI-SPEC does not give: "Texto da mensagem".
- Extra files: `MessageText.tsx` and `editing.ts` (shared by both lists).
- A message now needs the store to be drawn, so `FeedItem.test.tsx` and `MessageItem.test.tsx` render inside a Provider.

**Total deviations:** 4 auto-fixed (3 bugs, 1 missing functionality). **Impact:** no scope added, no dependency added.

## TDD Gate Compliance

- Task 2: RED `a60d0a2` (18 tests failing), GREEN `a71a80d`.
- Some tests of the RED commit already passed, because Task 1 had built that part (the same text keeps the button off, a new text gets a new id, the whisper keeps its outline). They stay as guards.
- The test of the edit that changes a height above was written with the GREEN code, not before.

## Mutation check

Nine changes were made in the source one at a time, tested and reverted. All made tests fail: the edit stored as public, pages without edits, another status for a hidden message, the scroll that follows during an edit, the anchor without edits, the counter with edits, an older page that ignores what waits, a box that always takes the focus, and the Sheet that takes Esc.

## Browser check

Two private windows of headless Edge (player and GM) with the local Worker: 24 checks passed in the last run. They cover the plan's human-check, the size of the pencil (32px, and 44px on touch, with the header still 20px tall), the box of 12 lines, the 320px column, a 400px window and a session that closes.

Two failures of the first runs were mistakes of the script: the GM's own new message takes the GM to the end, as it should, and the script reloaded the page in the middle of its first load.

The script is temporary and was not committed. It left tables named "Checagem de edição" in the local development database.

## Tracer gate

The `<verify>` of Task 1 passed in full right before its commit. There was no stop: `human_verify_mode` is `end-of-phase`, as in 02-01 to 02-09.

## Not verified (pending for the author)

- **Task 1 (human-check):** local, two windows: the player edits an action; the other window changes the text in place and shows "editada", without moving the scroll. A script did it; nobody judged how it feels.
- WebView2 (the installed app) was not run, only Edge.
- Nobody listened with a screen reader, and an IME was only simulated.

## Known Limits

- **An edit left behind is lost when another one starts.** With a changed edit in a place that is not on screen (the Conversa's Sheet closed, another tab, another table), "Editar" on another message replaces it without asking. The other choice was a button that seems to do nothing.
- If the session closes while an edit is open, the box stays and saving answers "A sessão foi encerrada e a mensagem não pode mais ser editada.". The read-only box with "Fechar edição" is in 02-11.
- After saving or discarding with the keyboard, the pencil gets the focus and shows its Tooltip "Editar".
- The new app needs the new server, and an old app ignores every live frame that has an edit. Deploy both together.

## Known Stubs

- `apps/desktop/src/features/edit/EditedMark.tsx`: the button "editada" says "Ver versões" to screen readers, but a click does nothing yet. The plan asks for it this way; 02-11 opens the versions (D6) from it.

## Issues Encountered

- `npx prettier --check .` reports 19 files in `components/ui`, the copied shadcn components. They were like this before this plan. Every other file passes. Written down in `deferred-items.md`.
- The rate-limit flake did not happen. `edits.test.ts` has one more test of that kind (61 requests).

## Verification Results

- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run check:pins`: exit 0
- `npx vitest run`: 80 files, 1285 tests passed
- `npm run smoke:local`: exit 0. It does not edit messages.

## User Setup Required

None.

## Next Phase Readiness

- Ready for 02-11: `EditedMark` waits for its click, `editMessage` and `readEvent` show how the versions route should answer a hidden message, and the leak scenarios already carry `editCanary`.
- FEED-05 and ACCS-06 stay Pending in REQUIREMENTS.md.
- Nothing was pushed or deployed.

## Self-Check: PASSED

- The created files exist.
- Commits d6d2e78, a60d0a2 and a71a80d are on master.
