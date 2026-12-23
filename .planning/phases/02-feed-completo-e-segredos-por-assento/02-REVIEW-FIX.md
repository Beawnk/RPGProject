---
phase: 02-feed-completo-e-segredos-por-assento
fixed_at: 2026-12-22T21:45:00-03:00
review_path: .planning/phases/02-feed-completo-e-segredos-por-assento/02-REVIEW.md
iteration: 1
fix_scope: all
findings_in_scope: 7
fixed: 7
skipped: 0
status: all_fixed
---

# Phase 2: Code Review Fix Report (plans 02-01 to 02-09)

**Source review:** 02-REVIEW.md (0 critical, 4 warning, 3 info)
**Where:** main checkout, branch `master`, by the orchestrator (no fixer agent). No dependency added, nothing pushed or deployed. The server code changed only for IN-03.

**Final gate:** typecheck, lint, `check:pins` and `prettier --check` ok; `vitest run` 77 files, **1184 tests passed** (1134 before the fixes, 1156 after the warnings).

## Fixed Issues

### WR-01: a second snapshot could drop a live message for good

**Commit:** d380ed9
**Files:** `packages/core/src/sync.ts`, `apps/desktop/src/services/sync.ts`, `apps/desktop/src/store/tableSlice.ts`, and their tests
**Applied fix:** with a sync cursor, `applySnapshot` takes only a newer chapter list. `startSync` catches up from the cursor when openTable's snapshot got there first. `isLateSnapshot` and `isSettled` are gone, since nothing needs them any more.
**Tests:** cases A and B of the review failed before the fix. Tests that described the old rule were rewritten for the new one.
**Trade-off:** on a return visit, the feed is refreshed by the catch-up of the socket and no longer by the HTTP snapshot. If the socket cannot open, the feed on screen stays as it was, under the connection banner.

### WR-02: false "Não foi possível abrir a mesa" on a return visit

**Commit:** 7b7a2b4
**Files:** `apps/desktop/src/store/tableSlice.ts` and its test
**Applied fix:** `catchUpApplied` sets the table ready and clears the error when the feed has a cursor. Both orders are tested.

### WR-03: "Responder em sussurro" in an old session changed the open session's composer

**Commit:** 859604c
**Files:** `apps/desktop/src/features/whisper/WhisperReply.tsx`, `WhisperFrame.test.tsx`
**Applied fix:** in the story, the button shows only when the open session is the one on screen.

### WR-04: two people with the same name could not be told apart

**Commit:** e8f3b9b
**Files:** `apps/desktop/src/lib/distinctNames.ts` (new), `apps/desktop/src/components/SeatName.tsx` (new), `tableSlice.ts`, `RecipientPicker.tsx`, `ParticipantRow.tsx`, `lib/initials.ts`, and tests
**Author's decision (2026-12-22):** tell them apart on screen; the server does not refuse repeated names.
**Applied fix:** `takeSeats` numbers repeated names once, by order of joining: "Ana (1)", "Ana (2)". The picker, participants, messages, system lines and whisper sentences therefore agree. Names that differ only by case or invisible characters count as repeated. The number is never cut in the picker and in the participants list, and the avatar shows "A1", "A2".
**Known limits:** numbers can change when somebody renames. In the closed "Para:" button a long name can still hide its number; the tooltip and the accessible name show it.

**Seen in the local app** (1280x800, GM seat, throwaway database): WR-03 and WR-04. WR-01 and WR-02 are timing problems and were checked by tests only.

### IN-01: look-alike names and invisible messages

**Commit:** fb27d26
**Files:** `packages/core/src/text.ts` and its test
**Applied fix:** `normalizeName` keeps U+200D and variation selectors only inside an emoji and removes every other invisible character. `normalizeText` turns a text with nothing visible (U+200B, U+3164, U+2800 and others) into an empty one, so the button stays off and the server refuses it. Names already stored change only at the next rename. Table names and session titles follow the same rule.
**Known limit:** U+200D also shapes letters in some scripts (Sinhala, for example), and there it is removed.

### IN-02: new messages did not show in a session reread from its start and then reopened

**Commit:** 8031258
**Files:** `tableSlice.ts` (`showChapterEnd`), `useMessageSender.ts`, `ReopenButton.tsx`, and tests
**Applied fix:** whoever clicks "Reabrir Sessão n" with that session on screen, or sends a message in it, goes to its end, where the new messages are.
**Kept on purpose:** somebody only reading stays where they are, and new messages wait for the last page, as plan 02-08 asks. Worth a look in the UAT.
**Checked by:** component tests only, not in the running app.

### IN-03: a repeated `clientCmdId` with other content got the old message back

**Commit:** c624e88
**Files:** `packages/core/src/messages.ts` (`isSameMessage`), `apps/server/src/rooms/TableRoom.ts`, and tests
**Applied fix:** type, text and people must match the stored message; otherwise the answer is `invalid_input` and nothing is stored. A real retry still works after the session closed or a recipient left. The comparison uses the row as first written, so the edits of plan 02-10 (separate events) do not affect it.
