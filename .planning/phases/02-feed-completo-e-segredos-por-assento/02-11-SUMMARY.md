---
phase: 02-feed-completo-e-segredos-por-assento
plan: 11
subsystem: feed
tags: [edits, versions, whisper, leak-test, dialog, focus, recovery, durable-objects, zod]

requires:
  - phase: 02-05
    provides: "startSync, catch-up pages, applyCatchUp and the sync cursor"
  - phase: 02-10
    provides: "message.edited events, editRefusal, applyEdits, EditBox, EditedMark, editCanary in the leak scenarios"
provides:
  - "GET /api/tables/:tableId/messages/:seq/versions and TableRoom.versions"
  - "Core: versionsSchema, Versions, Version, MAX_VERSIONS; CurrentEvent.latestEditSeq"
  - "Desktop: VersionsDialog (D6), EditedMark opens it, getVersions, editedMarkId"
  - "EditBox for a session that closed: read-only text with 'Fechar edição'; Editing.refusedRevision"
  - "Leak matrix: ReadPath.whisperOnly, and every 404 checked word for word"
  - "test/fakeRoom.ts: one log served both as live pushes and as catch-up pages"
affects: [02-12, 02-13, 02-14, 02-15, 02-16]

actuals:
  tokens: 21502
  tasks: 2
  commits: 3

tech-stack:
  added: []
  patterns:
    - "A read about one hidden thing answers like a read about nothing: same status, headers and body"
    - "A read path without the public marker is `whisperOnly`: its 200 needs both canaries"
    - "A dialog of long text puts the first focus on the text, so the keys scroll it and no Tooltip opens by itself"

key-files:
  created:
    - apps/desktop/src/features/edit/{VersionsDialog,VersionsDialog.test}.tsx
    - apps/desktop/src/test/fakeRoom.ts
  modified:
    - packages/core/src/{limits,edits}.ts
    - packages/core/test/edits.test.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/src/http/routes/tables.ts
    - apps/server/test/{helpers,edits.test,leak.test,unknown-table.test}.ts
    - apps/desktop/src/services/{api,sync.test}.ts
    - apps/desktop/src/store/composerSlice.ts
    - apps/desktop/src/features/edit/{EditBox.tsx,EditBox.test.tsx,EditedMark.tsx,MessageText.tsx,editing.ts}
    - apps/desktop/src/features/feed/{MessageItem,FeedList.test}.tsx
    - apps/desktop/src/features/conversation/ConversationItem.tsx
    - apps/desktop/src/routes/TableScreen.test.tsx
    - apps/desktop/src/test/fixtures.ts
    - apps/desktop/src/strings.ts

key-decisions:
  - "The versions of a hidden message, of a system line, of an edit and of a seq that does not exist all answer the same 404 not_found"
  - "The versions open for whoever received the message, with the session open or closed; the client reads them again when a newer edit of that message arrives and keeps the old list on screen until the answer"
  - "An edit caught by a closing session becomes read-only only when there is a new text to copy; otherwise the box closes. A save on its way waits for its answer first"
  - "A 409 chapter_closed counts only for the list of sessions the author held (refusedRevision, the rule the composers already use), so a reopened session gives the box back"

patterns-established:
  - "A test of recovery compares the whole feed of a client that dropped with one that stayed, both fed by test/fakeRoom.ts; a new event kind goes into playWhileAway"

requirements-completed: [FEED-05, FEED-08]

coverage:
  - id: D1
    description: "Whoever received a message reads every text it had, oldest first from the server, also with the session closed; at most the original and its 99 newest edits"
    requirement: "FEED-05"
    verification:
      - kind: integration
        ref: "apps/server/test/edits.test.ts#GET /messages/:seq/versions (FEED-05, Phase 2 D-10)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The versions of a whisper reach only who got it and the GM; anybody else gets the answer of a message that does not exist"
    requirement: "ACCS-06"
    verification:
      - kind: integration
        ref: "apps/server/test/leak.test.ts#whisper leak matrix (ACCS-06, Phase 2 D-26)"
        status: pass
      - kind: integration
        ref: "apps/server/test/edits.test.ts#a whisper: its recipient and the GM who was not chosen read it; a third player gets the answer of a seq that does not exist (T-02-11-02)"
        status: pass
    human_judgment: false
  - id: D3
    description: "D6: order and labels, loading, error with retry, one X, focus, text size, and a live edit with the dialog open"
    requirement: "FEED-05"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/edit/VersionsDialog.test.tsx"
        status: pass
    human_judgment: false
  - id: D4
    description: "Two edits seen from three windows, and a whisper's versions for the GM and the recipient"
    requirement: "FEED-05"
    verification:
      - kind: manual_procedural
        ref: "Private contexts of headless Edge against the local Worker: 29 checks passed"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check of Task 1. A script did it; the author has not seen it, and WebView2 was not run"
  - id: D5
    description: "The session closes with an edit open: read-only text to copy, or the box just closes; a 409 ends the same; reopening gives it back"
    requirement: "FEED-05"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/edit/EditBox.test.tsx#the session closes with an edit open (UI-SPEC Sessão encerrada não aceita edição)"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/routes/TableScreen.test.tsx#the footer and the box both say it, and reopening gives both back"
        status: pass
    human_judgment: false
  - id: D6
    description: "Somebody else's edit changes the text in place, with the same scrollTop and no 'Novas mensagens'"
    requirement: "FEED-05"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/feed/FeedList.test.tsx#changes the text in its place: same position, no 'Novas mensagens' (backstop)"
        status: pass
    human_judgment: false
  - id: D7
    description: "A client that dropped ends equal to one that did not, whatever happened meanwhile, and 'Conectado de novo.' shows only after the last page"
    requirement: "FEED-08"
    verification:
      - kind: unit
        ref: "apps/desktop/src/services/sync.test.ts#the one who dropped ends like the one who did not (FEED-08 backstop, Phase 2 D-27)"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/routes/TableScreen.test.tsx#TableScreen of who dropped and of who did not (FEED-08 backstop)"
        status: pass
    human_judgment: false

duration: 16min
completed: 2026-12-22
status: complete
---

# Phase 2 Plan 11: O que mudou, versões anteriores e edição ao vivo Summary

**"editada" opens every text a message had, for exactly who received it, from a route that answers a hidden message like one that does not exist; an edit caught by a closing session leaves its text to be copied; and a client that dropped is proven to end equal to one that did not.**

## Performance

- **Duration:** about 16 min
- **Started:** 2026-12-23T01:44Z
- **Completed:** 2026-12-23T02:01Z
- **Tasks:** 2
- **Files:** 26 changed (1454 insertions, 68 deletions)
- **Tests:** 1333 passing in 81 files (1285 before the plan): core 324, server 229, desktop 780

## Accomplishments

- `GET /messages/:seq/versions`: the original decides who may ask, and it and its edits leave through `readVisible`.
- The route is in `READ_PATHS`: author, recipients and GM get 200 with both canaries, any other member gets 404 `not_found`.
- D6 as in the UI-SPEC: one sentence, one X, newest first, its own scroll. A live edit enters the open list without a blink.
- When the session closes, a changed edit stays as read-only text with the reason and "Fechar edição".
- The recovery test plays messages, whispers, edits, a title, a closing, a reopening and a new session, and compares the two whole `feed` objects.

## Task Commits

1. **Task 1 (tracer): "editada" shows what the message said before** - `dfc5060` (feat)
2. **Task 2 RED: an edit caught by a closing session** - `5bd5ba9` (test)
3. **Task 2 GREEN** - `8efa6cb` (feat)

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A refused save would have left a dead "Tentar de novo"**
- **Found during:** Task 2
- **Issue:** since 02-10, a 409 showed the reason beside a retry that could never work, and the same error would have stayed after the session reopened.
- **Fix:** the refusal is tied to the list of sessions the author held (`refusedRevision`), like in the composers.
- **Files:** `composerSlice.ts` (not in the plan's list), `EditBox.tsx`
- **Commit:** 8efa6cb

The recovery and live-edit tests found nothing to fix.

### Differences from the plan's text

- `CurrentEvent` has a new field, `latestEditSeq`, which the dialog needs to know there is something new to read.
- `EditedMark` now takes the whole event.
- **Leak matrix:** the versions never hold the public marker, so a path can be `whisperOnly`, and then any 200 needs both canaries. Every 404 of the matrix is now compared word for word, in all paths.
- **When a live update of the list fails,** the list stays and the error shows above it. The UI-SPEC only describes the error of the first read.
- **First focus on the texts,** not on the X: there its Tooltip would open by itself and take the first Esc.
- **If the lost save did arrive** and the session closed, the box closes: there is nothing left to copy.
- "Carregando as versões…" exists only for screen readers. The UI-SPEC gives no text for it.
- The 02-10 test of a save answered 409 was replaced by the new behavior.
- Extra files: `test/fakeRoom.ts`, and the item components that pass the event along.

**Total deviations:** 1 auto-fixed (bug). **Impact:** no scope added, no dependency added.

## TDD Gate Compliance

- Task 2: RED `5bd5ba9` (8 tests failing: 7 in `EditBox`, 1 in `TableScreen`), GREEN `8efa6cb`.
- The live-edit test and the recovery tests passed at once in the RED commit, because 02-05 and 02-10 had built that part. They are guards.
- Task 1 is a tracer without `tdd`: its tests are in the same commit.

## Mutation check

Thirteen changes were made in the source one at a time, tested and reverted. Twelve made tests fail, among them: another status for a hidden message, versions read with the GM's eyes, the oldest edits kept instead of the newest, a live edit that is not read, a refusal that outlives the reopening, a catch-up without edits, and "Conectado de novo." before the last page.

One survived: placing the events of a page before its list of sessions. It gives the same result, because events of an unknown session wait in `pending` until the list arrives.

## Browser check

Private windows of headless Edge (Ana, the GM, Bia, and one of 400px) with the local Worker: 29 checks passed in the last run. They cover the plan's human-check and:

- 560px, 16px of padding, one 44px X, and one Esc to close;
- 8,000 characters with a 300-character word: no horizontal scroll, height up to 70vh, PageDown scrolls;
- a live version above does not move the text being read;
- a third player gets the same answer for the whisper and for seq 9999;
- the session closing during an edit, and reopening;
- the Conversa in the Sheet at 400px: Esc closes only the versions.

One check failed in the first run: the script measured the width in the middle of the opening animation. The script is temporary and was not committed. It left tables named "Checagem de versões" in the local development database.

## Tracer gate

The `<verify>` of Task 1 passed in full right before its commit. There was no stop: `human_verify_mode` is `end-of-phase`.

## Not verified (pending for the author)

- **Task 1 (human-check):** local: edit a message twice; "editada" lists the current version, the middle one and the original with date and time, in both windows; a whisper's versions open for the GM and the recipient. A script did it; nobody judged how it feels.
- WebView2 (the installed app) was not run, only Edge.
- Nobody listened with a screen reader.
- The recovery was proven with a fake room, not by cutting a real network. 02-16 observes that.

## Known Limits

- **Opening the next session over the open one takes the box off the screen.** Everybody who was on the old session goes to the new one (D-13), so the author does not see the read-only text. It stays in memory: back in the old session, on that message, it is there. Closing the session with "Encerrar sessão" works as in the UI-SPEC until the next one opens.
- For the same reason, an open versions dialog closes when its session leaves the screen.
- A message edited more than 99 times shows the original and its 99 newest edits. Nothing is deleted.
- After closing the versions with the keyboard, "editada" gets the focus and shows its Tooltip.
- The new app needs the new server. Deploy both together.

## Known Stubs

None. The one of 02-10 ("editada" without a click) is closed by this plan.

## Threat Flags

None: the only new surface is the versions route, which is in the plan's threat model.

## Verification Results

- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run check:pins`: exit 0
- `npx vitest run`: 81 files, 1333 tests passed
- `npm run smoke:local`: exit 0. It does not read versions.
- Prettier: every changed file passes.

## Issues Encountered

None. The rate-limit flake of `deferred-items.md` did not happen.

## User Setup Required

None.

## Next Phase Readiness

- Ready for 02-12. A new read path still gets an entry in `READ_PATHS`, and a new event kind goes into `playWhileAway`.
- FEED-05 and FEED-08 are marked complete, as the plan allows; ACCS-06 stays Pending.
- GSD's shared-ID check would hold both until 02-16, which also lists them. The plan decides here, like 02-08 did with FEED-06. If a UAT item of 02-16 finds a gap, the requirement goes back to Pending.
- Nothing was pushed or deployed.

## Self-Check: PASSED

- The created files exist.
- Commits dfc5060, 5bd5ba9 and 8efa6cb are on master.
