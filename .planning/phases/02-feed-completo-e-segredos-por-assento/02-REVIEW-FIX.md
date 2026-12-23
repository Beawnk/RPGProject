---
phase: 02-feed-completo-e-segredos-por-assento
fixed_at: 2026-12-22T21:45:00-03:00
review_path: .planning/phases/02-feed-completo-e-segredos-por-assento/02-REVIEW.md
iteration: 1
fix_scope: critical_warning
findings_in_scope: 4
fixed: 4
skipped: 0
status: all_fixed
---

# Phase 2: Code Review Fix Report (plans 02-01 to 02-09)

**Source review:** 02-REVIEW.md (0 critical, 4 warning, 3 info)
**Where:** main checkout, branch `master`, by the orchestrator (no fixer agent). No dependency added, nothing pushed or deployed. The server code did not change.

**Final gate:** typecheck, lint, `check:pins` and `prettier --check` ok; `vitest run` 77 files, **1156 tests passed** (1134 before).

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

## Not fixed (Info, out of scope)

- **IN-01:** the numbering covers names that differ by invisible characters. Still open: `normalizeName` accepts them, and a message made only of U+200B is accepted.
- **IN-02:** in a session read from its beginning and then reopened, new messages do not show. No pending plan covers it.
- **IN-03:** the server answers a repeated `clientCmdId` with the old event even when the text or recipients differ.
