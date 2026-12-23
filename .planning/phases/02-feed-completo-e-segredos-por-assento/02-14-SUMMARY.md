---
phase: 02-feed-completo-e-segredos-por-assento
plan: 14
subsystem: ui
tags: [recovery-code, join-screen, dialog, clipboard, pt-BR, a11y, react]

requires:
  - phase: 02-13
    provides: "getRecovery, createRecovery, revokeRecovery, codePreviewSchema by kind (replacesSeatName, four statuses), RecoveryDialog and S2 in their first form"
  - phase: 01-05
    provides: "CopyButton, ConfirmInviteAction, inviteLink and the D1 copy fallback"
provides:
  - "S2 with every refusal explained before sending, the line about the replaced seat and 'Você vai voltar como {nome}.' with 'Trocar nome'"
  - "D3 with the ready message, the validity, 'Cancelar código' with confirmation and the errors inside the dialog"
affects: [02-15, 02-16]

actuals:
  tokens: 11497
  tasks: 2
  commits: 3

tech-stack:
  added: []
  patterns:
    - "A choice made on one form of a shared screen ('Trocar nome') counts only for the form that was on screen at the click"
    - "A sentence with a name in a component that took a string takes a ReactNode, so the name goes in a bdi"

key-files:
  created:
    - apps/desktop/src/features/recovery/RecoveryDialog.test.tsx
  modified:
    - apps/desktop/src/routes/JoinScreen.tsx
    - apps/desktop/src/routes/JoinScreen.test.tsx
    - apps/desktop/src/features/recovery/RecoveryDialog.tsx
    - apps/desktop/src/features/participants/ParticipantRow.tsx
    - apps/desktop/src/features/participants/ParticipantsPanel.test.tsx
    - apps/desktop/src/features/identity/NameLine.tsx
    - apps/desktop/src/features/invite/CopyButton.tsx
    - apps/desktop/src/features/invite/ConfirmInviteAction.tsx
    - apps/desktop/src/strings.ts

key-decisions:
  - "A name change opened on the invite form is not applied to a recovery: the recovery card shows the device's real name, and only its own 'Trocar nome' renames"
  - "An unknown code turns the S2 button off, for both kinds of code, since the server cannot say which kind a code nobody issued was"
  - "D3 shows the explanation and the warning only without a code; with a code, the validity line is the dialog's accessible description"

patterns-established:
  - "D3 follows D1: body mounted only while open, a failed load offers only 'Tentar de novo', a failed change keeps the state on screen"

requirements-completed: []

coverage:
  - id: D1
    description: "S2 explains an expired, used, cancelled or unknown recovery code in the card before sending, with the button off"
    requirement: "ACCS-05"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/routes/JoinScreen.test.tsx#JoinScreen with a recovery code (ACCS-05, Phase 2 D-21, D-24)"
        status: pass
    human_judgment: false
  - id: D2
    description: "S2 says which later seat leaves the list, tells a known device as whom it comes back, renames only after 'Trocar nome', and goes back to the invite form for an invite code"
    requirement: "ACCS-05"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/routes/JoinScreen.test.tsx#JoinScreen with a recovery code (ACCS-05, Phase 2 D-21, D-24)"
        status: pass
    human_judgment: false
  - id: D3
    description: "D3 copies the code and the ready message, shows the validity, selects the text when the clipboard refuses, and cancels the code after a confirmation"
    requirement: "ACCS-05"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/recovery/RecoveryDialog.test.tsx"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/participants/ParticipantsPanel.test.tsx#the message to copy names the player and the table on screen"
        status: pass
    human_judgment: false
  - id: D4
    description: "A failed load of D3 never offers 'Gerar código', so a live code is not replaced by accident"
    requirement: "ACCS-05"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/recovery/RecoveryDialog.test.tsx#offers only 'Tentar de novo', never 'Gerar código', and loads again on click"
        status: pass
    human_judgment: false
  - id: D5
    description: "A beginner understands the recovery screen without help (D-24), with a code the GM cancelled"
    requirement: "ACCS-05"
    verification: []
    human_judgment: true
    rationale: "Plan's human-check of Task 1, deferred to the end of the phase. No browser was opened in this plan"

duration: 7min
completed: 2026-12-23
status: complete
---

# Phase 2 Plan 14: D3 e S2 completos Summary

**Whoever types a recovery code that no longer works reads why before pressing anything, and the GM has a message ready to paste, sees until when the code is valid and can cancel it.**

## Performance

- **Duration:** about 7 min
- **Started:** 2026-12-23T07:16Z
- **Completed:** 2026-12-23T07:24Z
- **Tasks:** 2
- **Files:** 10 changed (754 insertions, 82 deletions)
- **Tests:** 1492 passing in 85 files (1462 before the plan)

## Accomplishments

- S2 turns the button off for a code nobody issued, not only for expired, used and cancelled ones, and explains it in the card.
- With a recovery code, S2 says that the seat created later leaves the participants list, and a known device reads "Você vai voltar como {nome}." with "Trocar nome".
- D3 has "Copiar mensagem para {nome}", "Vale até {data} às {hora}, uma vez só." and "Cancelar código" with its confirmation.
- The copied message, pasted whole into the code field, still gives the code.

## Task Commits

1. **Task 1 (tracer): S2 explains a recovery code before it is sent** - `c668d41` (feat)
2. **Task 2 RED: failing tests for the complete D3** - `d5074b5` (test)
3. **Task 2 GREEN: message, validity and cancel** - `3c41f63` (feat)

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

No bug or missing piece had to be fixed outside the two tasks. These are the differences from the plan's text:

- **Files not in the list:** `NameLine.tsx` got an optional `sentence` ("Você vai voltar como") and draws the name in a `bdi`; `CopyButton.tsx` and `ConfirmInviteAction.tsx` take a `ReactNode` where they took a `string`, so the names of D3 go in a `bdi`; `ParticipantsPanel.test.tsx` got one test for the table name in the message.
- **Invite screens touched:** the invite preview of S2 and the "Você vai entrar como" line now isolate their names in `bdi` too. An unknown invite code now also turns the button off.
- **D3 without a code:** 02-13 showed the explanation and the warning in both states. Now they show only without a code, as the UI-SPEC lists them.

**Total deviations:** 0 auto-fixed. **Impact:** no scope added, no dependency added.

## TDD Gate Compliance

- Task 2: RED `d5074b5` (7 failing, 6 passing already: 02-13 had built the load failure, generating and its error, and the code copy), GREEN `3c41f63`. The RED commit does not typecheck on its own, because the test passes the new `tableName` prop.
- Task 1 is a tracer without `tdd`: its tests were run failing (6) before the code, and are in the same commit.

## Tracer gate

`npx vitest run --project desktop JoinScreen strings`, typecheck and lint passed right before the commit of Task 1. There was no stop: `human_verify_mode` is `end-of-phase`.

## Not verified (pending for the author)

- **Task 1 (human-check):** local, with a code cancelled by the GM, the S2 card explains it before any click.
- No browser and no WebView2 were opened in this plan: everything was checked in jsdom. The look of D3 and S2 (the long message button, the dialog with the fallback text in a small window) has not been seen.
- Nobody listened with a screen reader.
- No beginner has used it (D-24): that is 02-16.
- `npm run smoke:local` was not run; no server file changed.

## Known Limits

- D3 does not follow the code live: if the player uses it while the dialog is open, the GM still sees it until reopening. "Cancelar código" then does nothing on the server and the dialog goes to the state without a code.
- By a link whose code is refused, a known device may have the focus on the button as it turns off. It was already so for refused recovery codes.
- Until 02-15 (local only): the old device's app still treats `seat_moved` like any failure.

## Known Stubs

None.

## Threat Flags

None. T-02-14-01 (only "Tentar de novo" on a failed load) and T-02-14-02 (late previews dropped, rename only by "Trocar nome") have tests; T-02-14-03 is accepted in the plan.

## Verification Results

- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run check:pins`: exit 0
- `npx vitest run`: 85 files, 1492 tests passed
- Prettier: every changed file passes.

## Issues Encountered

One lint error during Task 2 (PLAT-06: visible attribute text built in the JSX), fixed before the commit by moving it to `strings.ts`.

## User Setup Required

None.

## Next Phase Readiness

- 02-15 can go on: nothing here depends on how the old device learns that the seat moved.
- ACCS-05 stays Pending until 02-15.
- Nothing was pushed or deployed.

## Self-Check: PASSED

- `RecoveryDialog.test.tsx` exists.
- Commits `c668d41`, `d5074b5` and `3c41f63` are on master.
