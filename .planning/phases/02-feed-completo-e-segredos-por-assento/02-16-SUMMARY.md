---
phase: 02-feed-completo-e-segredos-por-assento
plan: 16
subsystem: release-uat
tags: [uat, deploy, smoke-test, reconnect, seat-recovery, sessions, two-computers]

requires:
  - phase: 02-15
    provides: "What the old device shows when its seat moved"
provides:
  - "scripts/smoke.mjs: 27 checks of the whole Phase 2, with a third device that must not receive the whispers"
  - "The five criteria of Phase 2 observed on two computers"
affects: ["Phase 2.1", "Phase 3.1 (accounts take the place of seat recovery)"]

tech-stack:
  added: []
  patterns: []

key-files:
  created:
    - .planning/phases/02-feed-completo-e-segredos-por-assento/02-16-ROTEIRO-TESTE.md
  modified:
    - scripts/smoke.mjs
    - README.md

key-decisions:
  - "The seat recovery test counts although the friend is not a beginner (author, 2026-12-27); accounts replace this flow in Phase 3.1"

requirements-completed: [ACCS-05, ACCS-06, FEED-03, FEED-04, FEED-05, FEED-06, FEED-08]

coverage:
  - id: D1
    description: "One command proves the whole phase over real HTTP and WebSocket, local and in production"
    verification:
      - kind: other
        ref: "npm run smoke:prod, 27 checks ok"
        status: pass
    human_judgment: false
  - id: D2
    description: "The five criteria of the phase observed by people on two computers"
    verification: []
    human_judgment: true
    rationale: "Multi-device behavior and use without help; answers of the author below"

completed: 2026-12-27
status: complete
---

# Phase 2 Plan 16: Publicar e jogar Summary

**The whole Phase 2 is published, checked by a 27-step smoke in production and used by the author and a friend on two computers, with no message lost and no help needed.**

## Task 1: smoke and README (commit `92d8ae1`)

Full gate exit 0: 87 test files, 1531 tests, build, `check:skeleton`, `smoke:local`.

## Task 2: publication

The author's answers, before any push or deploy: "espera e tira a linha" (attribution line removed from 4 commits, hashes in `bc665d9`), then, on 2026-12-23, **"pode publicar"**.

- `git push`: `20e7d1d..bc665d9`, 100 commits.
- `npm run deploy`: exit 0, version `9a6c09ce-5aa7-4793-a199-bfa363225387`.
- `npm run smoke:prod`: exit 0, 27 checks ok. Player 2 got nothing of the whispers, live or in the four reads.
- CI run 51439067140: `check` and `windows-installer` passed.

Second publication on 2026-12-24, with the adjustments she asked for during the test ("da push e publica pra eu poder testar essas coisas"): `bc665d9..95fafcf`, version `954f269e-bccf-4122-a70d-14ea1de2eec5`, `smoke:prod` exit 0. Blocks 4, 5, 7 and 8 were tested on the version published in 02.2-12.

## Task 3: answers to items 1 to 8

"Covered" means she did not mention the item on 2026-12-27 and wrote "Tudo q eu não respondi foi testado e deu OK."

| Item | Script | Result |
|------|--------|--------|
| 1. Whisper | Block 1 | Passed, 2026-12-24: "Fiz todo o bloco de 1 a 3, deu tudo certo" |
| 2. Conversa and edit | Blocks 2 and 3 | Passed, same answer |
| 3. From one day to the next | Block 7 | Passed, 2026-12-27: "Tudo certo" |
| 4. Lost connection | Block 4 | Passed (covered). The banner never appeared without a real loss ("Não apareceu") |
| 5. Recover the seat | Block 5 | Passed, **no help needed**: "Ele não precisou de nada de ajuda em nenhuma parte do app". He is not a beginner; the author accepts the answer |
| 6. Table of Phase 1 | Block 6 | Passed, 2026-12-24: "Fiz o bloco 6, tudo certo" |
| 7. The two doubts | Block 6 | Passed, no complaint. A session of about 1,000 messages was not measured |
| 8. Texts and antivirus | Block 8 | Passed (covered). On 2026-12-24: "Do bloco 0 nada reclamou" |

Extras E1 to E7 of the script: passed (covered).

The friend also opened his own table and invited the author without help.

## What she noticed, not gaps

- **5.6, old browser:** "a mesa sumiu, não sei se era pra acontecer, mas por mim não tem problema, só acho bom avisar." The table leaving "Minhas mesas" is by design (02-UI-SPEC, "Aparelho antigo depois da recuperação"). Her answer does not say whether the notice "Seu lugar foi para outro aparelho" was on screen before. Accounts replace this flow in Phase 3.1.
- **A closed session opens at its beginning:** by design (`openedFrom` in `packages/core/src/sync.ts`); an open session opens at the end. She accepts it once there is a button to the last message.
- **Same names:** the friend disliked "Ana (1)" and "Ana (2)" (WR-04, `distinctNames.ts`). To be decided by the author, see the pending todo.

## Deviations from Plan

The recovery test was meant for a beginner. A beginner still has to do the main action of a later phase without help (cross-cutting rule of the roadmap).

## Next Phase Readiness

- Still open to close Phase 2: the end-of-phase steps of execute-phase (code review of the plans after 02-09, regression gate, gsd-verifier, security gate).
- `refs/backup/antes-de-tirar-coautoria` (local only) can be deleted if the author agrees.
