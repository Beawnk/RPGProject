---
phase: 02-feed-completo-e-segredos-por-assento
plan: 06
subsystem: feed
tags: [chapters, dropdown-menu, alert-dialog, durable-objects, idempotency, drafts, redux-toolkit, zod]

requires:
  - phase: 02-01
    provides: "chapters table, revisioned list, openChapter, checkSeatAction, StoryNotice, session lines"
  - phase: 02-03
    provides: "drafts and send state per table and channel in composerSlice, useMessageSender, the Conversa"
  - phase: 02-05
    provides: "catch-up that returns every visible event type with the chapter list"
provides:
  - "POST /api/tables/:tableId/chapters/:number/close and /reopen (200 { chapters })"
  - "TableRoom.closeChapter and reopenChapter, both over changeChapter (one transaction, no-op without event or revision)"
  - "Core: chapterNumberSchema, canReopen, error code chapter_not_reopenable (409)"
  - "Desktop: TableMenu (M1), CloseChapterDialog, ReopenButton, AskNextSession, components/ui/dropdown-menu"
  - "Desktop: storyNotice (labels.ts), the one function that picks the story footer's text and buttons"
  - "Desktop: composer.askedNext and nextSessionAsked; Draft.refusedRevision"
  - "Server test helper changeChapter"
affects: [02-07, 02-08, 02-10, 02-12, 02-14, 02-15, 02-16]

actuals:
  tokens: 25581
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "A command that is a no-op when the state is already the asked one needs no clientCmdId, and answers the current list"
    - "A dialog opened by a menu item is controlled, rendered outside the menu, and gives the focus back to the menu's button"
    - "What is about one closing of a session is keyed by number and closedAt"
    - "className overrides on AlertDialogAction and AlertDialogCancel are merged by Button"

key-files:
  created:
    - apps/desktop/src/components/ui/dropdown-menu.tsx
    - apps/desktop/src/features/table/TableMenu.tsx
    - apps/desktop/src/features/table/TableMenu.test.tsx
    - apps/desktop/src/features/chapters/CloseChapterDialog.tsx
    - apps/desktop/src/features/chapters/ReopenButton.tsx
    - apps/desktop/src/features/chapters/AskNextSession.tsx
  modified:
    - packages/core/src/{chapters,errors}.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/src/http/routes/chapters.ts
    - apps/server/test/{helpers,chapters.test,catchup.test,unknown-table.test}.ts
    - apps/desktop/src/components/ui/alert-dialog.tsx
    - apps/desktop/src/components/class-merge.test.tsx
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/store/composerSlice.ts
    - apps/desktop/src/features/composer/useMessageSender.ts
    - apps/desktop/src/features/chapters/{StoryNotice.tsx,labels.ts}
    - apps/desktop/src/features/feed/FeedList.tsx
    - apps/desktop/src/routes/TableScreen.tsx
    - apps/desktop/src/strings.ts

key-decisions:
  - "Closing and reopening carry no clientCmdId: asking twice leaves the same state and writes nothing"
  - "A chapter path number that is not plain digits from 1 up answers 404 not_found, like a number the table does not have"
  - "A story message refused with no_open_chapter shows that sentence only while the chapter list it was sent under is still the current one; the text and the id stay"
  - "'Pedido enviado' and the request's clientCmdId belong to one closing (number and closedAt)"
  - "storyNotice returns null when the composer should show, so TableScreen has no rule of its own"

patterns-established:
  - "New chapter command that changes a row: changeChapter (permission, existence, rule, event, revision, pushes)"

requirements-completed: []

coverage:
  - id: D1
    description: "The GM closes the open chapter and reopens the last closed one; an older one answers 409; a player answers 403; unknown numbers 404; no-ops write nothing"
    requirement: "FEED-06"
    verification:
      - kind: unit
        ref: "packages/core/test/chapters.test.ts#canReopen (Phase 2 D-16)"
        status: pass
      - kind: integration
        ref: "apps/server/test/chapters.test.ts#POST /chapters/:number/close and /reopen (FEED-06, Phase 2 D-15, D-16, D-19)"
        status: pass
    human_judgment: false
  - id: D2
    description: "A close and a reopening missed offline arrive by the catch-up"
    requirement: "FEED-06"
    verification:
      - kind: integration
        ref: "apps/server/test/catchup.test.ts#brings a session closed and reopened meanwhile (FEED-06)"
        status: pass
    human_judgment: false
  - id: D3
    description: "The '⋯' menu shows only for the GM, with 'Convidar' and, while a session is open, 'Encerrar Sessão {n}' in red; the confirmation stays open on failure"
    requirement: "FEED-06"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/table/TableMenu.test.tsx"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check: the author looks at the menu, the lines and the notice in two windows"
  - id: D4
    description: "The text being typed and its pending clientCmdId come back when the session is reopened or the next one opens"
    requirement: "FEED-06"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/routes/TableScreen.test.tsx#TableScreen keeps the draft when the session closes (Phase 2 D-15)"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/composer/Composer.test.tsx#Composer when the session closes under a send (409 no_open_chapter, Phase 2 D-15)"
        status: pass
    human_judgment: false
  - id: D5
    description: "'Pedir a próxima sessão' posts once per click, never without one, and can be used again after another closing"
    requirement: "FEED-03"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/chapters/StoryNotice.test.tsx#'Pedir a próxima sessão' (FEED-06, FEED-03)"
        status: pass
    human_judgment: false
  - id: D6
    description: "A closed session without messages shows its start and end lines and 'Nenhuma mensagem nesta sessão.'"
    requirement: "FEED-06"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/feed/FeedList.test.tsx#FeedList session lines (FEED-06, Phase 2 D-13)"
        status: pass
    human_judgment: false

duration: 15min
completed: 2026-12-22
status: complete
---

# Phase 2 Plan 06: Encerrar, reabrir e pedir a próxima sessão Summary

**The GM closes the session from a new "⋯" menu and reopens the last one with one click, through two commands checked inside one room transaction; the story footer explains it to each role, keeps what was being typed, and lets a player ask for the next session in the Conversa.**

## Performance

- **Duration:** 15 min (to the last task commit)
- **Started:** 2026-12-22T14:39:51Z
- **Completed:** 2026-12-22T14:54:41Z
- **Tasks:** 2
- **Files:** 33 changed (1797 insertions, 109 deletions)
- **Tests:** 868 passing in 71 files (808 in 70 before the plan): core 225, server 164, desktop 479

## Accomplishments

- `closeChapter` and `reopenChapter` share one method: member, permission, existence and rule are checked before the first write, and the pushes go out in the order of 02-01 (`chapters`, then the event). A request that changes nothing answers the list and writes no event and no revision.
- "Convidar" moved into the "⋯" menu, which only the GM has. "Encerrar Sessão {n}" asks for confirmation, stays open when it fails, and works on the second try.
- `storyNotice` is the only place that chooses the footer's text and buttons. 02-07 adds its rows there.
- A player's "Pedir a próxima sessão" sends one normal message to the Conversa per click.

## Task Commits

1. **Task 1 (tracer): the GM closes and reopens** - `c633c6d` (feat)
2. **Task 2 RED: kept draft, empty closed session, request** - `b485863` (test)
3. **Task 2 GREEN** - `62ca4f5` (feat)
4. **Fix found in the browser: the red confirmation button** - `d0f840b` (fix)

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] "Encerrar sessão" was green in the browser**
- **Found during:** the browser check after Task 2
- **Issue:** `AlertDialogAction` put `className` on the inner element, and Slot only joins the two lists. `bg-primary` and `bg-destructive-strong` were both there, and `bg-primary` won. "Revogar convite" has used the same component since Phase 1, so it had the same defect. The unit test had passed because it only looked for the red class.
- **Fix:** `AlertDialogAction` and `AlertDialogCancel` pass `className` to `Button`, whose `cn` merges it. New test in `class-merge.test.tsx`, failing before the fix.
- **Files:** `components/ui/alert-dialog.tsx`, `components/class-merge.test.tsx` (not in the plan's list)
- **Verification:** the button's computed color in Edge is `rgb(180, 35, 42)`. "Revogar convite" was not opened in the browser.
- **Commit:** d0f840b

**2. [Rule 2 - Missing functionality] A refused message does not say "nenhuma sessão aberta" over an open session**
- **Found during:** Task 2
- **Issue:** the plan shows the copy of `no_open_chapter` and keeps the draft. When the session came back, that sentence would still be there and be false.
- **Fix:** the draft remembers the chapter revision the message was sent under (`refusedRevision`); the sentence shows only while that list is current. A network failure still shows its own error after the return.
- **Commit:** 62ca4f5

### Differences in files

- `rows.ts`, `FeedItem.tsx` and `SystemLine.tsx` did not change: 02-01 had already built the line "{mestre} reabriu a sessão" with the name in `bdi`. A new case in `rows.test.ts` covers its order.
- `Composer.tsx` did not change; `useMessageSender.ts` and `labels.ts` did.
- `dropdown-menu.tsx` came from the shadcn registry file (plain download, no `npx`, nothing installed). Two edits: `font-semibold`, and the focused red item keeps the neutral background of the UI-SPEC.
- While closing or reopening runs, the button is off with a spinner and keeps its label: the UI-SPEC has no text for that moment.

**Total deviations:** 2 auto-fixed (1 bug, 1 missing functionality). **Impact:** no scope added.

## TDD Gate Compliance

Task 2: RED `b485863` (25 failing tests), GREEN `62ca4f5`. The three `TableScreen` tests of the kept draft already passed in RED: 02-03 had moved the draft to the store, and the plan asks for the proof. They stay as regression tests.

## Mutation check

Twelve changes were made in the source one at a time, tested and reverted: the two conditions of reopening (core and room), the two no-ops, the revision on a no-op, the request's id, its closing, its key and its disabled state, the stale refusal, the dialog that stays open, and the menu hidden from players. All twelve made a test fail.

## Browser check

Real Edge (headless) with the local Worker, the GM and a player on screen, 1280px and 400px: 26 checks passed. They cover the menu's size and color, closing, the notice of each role, the request arriving live, the reopening with the player's draft back, the focus after the dialog, clicks still working after each dialog, and no horizontal overflow at 400px.

## Tracer gate

The `<verify>` of Task 1 passed in full right before its commit. As in 02-01 to 02-05, there was no stop: `human_verify_mode` is `end-of-phase`.

## Not verified

- **Human-check of Task 1, pending for the author:** two local windows; the GM closes "Sessão 1" in the "⋯" menu, the end line appears for both and the player's composer turns into the notice; "Reabrir Sessão 1" brings the composer back with the line of the reopening. The automated browser check went through this path, but nobody has judged how it looks.

## Known Limits

- After "Reabrir Sessão {n}" the button disappears and the keyboard focus goes to the page, not to the composer.
- The footer's buttons are 36px high, like "Abrir Sessão {n}" from 02-01; the UI-SPEC's minimum target is 44px.
- The new app needs the new server for closing and reopening.

## Known Stubs

None.

## Issues Encountered

None besides the deviations.

## Verification Results

- `npx vitest run`: 71 files, 868 tests passed
- `npm run typecheck`, `npm run lint`, `npm run build`: exit 0
- `npm run smoke:local`: exit 0. It does not close or reopen a session.

## User Setup Required

None.

## Next Phase Readiness

- Ready for 02-07. `storyNotice` already leaves the GM without buttons on an older closed session when none is open; the row with "Ir para a Sessão {m}" is missing. `ReopenButton` is ready for the footer of the list.
- FEED-06 stays Pending until 02-08 and FEED-03 until 02-12.
- Nothing was pushed or deployed, and no dependency was added.

## Self-Check: PASSED

- The six created files exist.
- Commits c633c6d, b485863, 62ca4f5 and d0f840b are on master.
