---
phase: 02-feed-completo-e-segredos-por-assento
verified: 2026-12-27T08:57:00Z
status: passed
score: 5/5 roadmap success criteria verified (1 by override); 183/183 plan must-have truths verified (3 by override)
behavior_unverified: 0
overrides_applied: 3
overrides:

  - must_have: "Teste em dois computadores: um participante iniciante recupera, sem ajuda, o próprio assento no segundo computador com o convite de recuperação gerado pelo mestre (ROADMAP criterion 5; same truth in 02-16)"
    reason: "The recovery was done on a second device without any help, but the friend is not a beginner. The author accepts the answer; accounts replace this flow in Phase 3.1. A beginner still has to do the main action of a later phase alone (cross-cutting rule of the roadmap)"
    accepted_by: "Bianca (author), 02-16-SUMMARY.md"
    accepted_at: "2026-12-27"

  - must_have: "The '⋯' menu shows only for the GM in this phase (a player never sees an empty menu) (02-06)"
    reason: "Phase 2.2 D-04 gives the menu to everybody, with the item 'Enfeites'. The intent holds: a player never sees an empty menu, nor 'Convidar' or 'Encerrar Sessão'"
    accepted_by: "Bianca (author), 02.2-CONTEXT.md D-04"
    accepted_at: "2026-12-25"

  - must_have: "The author's two open observations are answered with facts: whether the click that only closes the session list bothers in practice, and whether a long session stutters (no virtualization above about 1,000 messages) (02-16)"
    reason: "The first is answered (no complaint). A session of about 1,000 messages was not measured, because it cannot be built by hand; about 60 messages scrolled without a problem"
    accepted_by: "Bianca (author), 02-16-SUMMARY.md"
    accepted_at: "2026-12-27"
---

# Phase 2: Feed completo e segredos por assento — Verification Report

**Phase Goal:** O feed vira a conversa completa da mesa: cada assento recebe só o que pode ver, sussurros e OOC funcionam, a sessão se divide em capítulos e nada se perde quando a conexão cai.
**Verified:** 2026-12-27T08:57:00Z, application code as of `f5ddc7e` (HEAD `6b993dd` only adds documents)
**Status:** passed
**Re-verification:** No — initial verification

> **How to read the evidence.** Three sources are kept apart. **Ran here:** 32 test files, 820 tests, plus `typecheck`, `lint` and one layout measurement. **Reported by the orchestrator:** the whole desktop suite (1231 tests), the server and core suites, and the production smoke (27 checks). **Observed by people:** the author's answers in `02-16-SUMMARY.md`. The author did not comment on every item: for the rest she wrote "Tudo q eu não respondi foi testado e deu OK", and those rows say "covered".

> **MVP-mode format note (warning, not a gap):** the roadmap marks Phase 2 `mode: mvp`, but the goal is a sentence and not an "As a …, I want to …, so that …." user story, like in Phase 1. The flow below comes straight from the goal.

## User Flow Coverage

| Step | Expected | Evidence | Status |
|------|----------|----------|--------|
| O mestre abre uma sessão | Only the GM; the story accepts messages only inside it | `TableRoom.openChapter` with `can(seat, "chapter:manage")` in the transaction; `postMessage` answers `no_open_chapter`; `chapters.test.ts`, `messages.test.ts`; blocks 1 and 7 | ✓ |
| Alguém sussurra | Only author, recipients and GM get it, live and read | `visibleTo` in `fanOutEvents` and `readVisible`; `leak.test.ts`; block 2 | ✓ |
| O grupo conversa fora da personagem | Own panel, quieter look, no chapter | type `ooc`, `chapter_number NULL`, `ConversationPanel`; `conversation.test.ts`; block 3 | ✓ |
| O autor corrige uma mensagem | New text for everybody, mark "editada", versions kept | `editMessage` writes `message.edited`; `EditedMark`, `VersionsDialog`; `edits.test.ts`; block 3 | ✓ |
| O mestre encerra, reabre, segue | Lines with date and time where it happened | `closeChapter`, `reopenChapter`, `rows.ts`, `strings.feed.chapterStarted/Closed/Reopened`; block 7 | ✓ |
| A conexão cai e volta | Everything missed arrives once | `startSync` + `catchUp` by `headSeq`; `sync.test.ts`, `catchup.test.ts`; block 4 | ✓ |
| Um jogador troca de computador | A GM code gives the same seat back | `redeemCode` / `recoverSeat`, `JoinScreen`, `SeatMoved`; `recovery.test.ts`; block 5 | ✓ |

## Goal Achievement

### Observable Truths (ROADMAP success criteria — the contract)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | O mestre sussurra para um jogador e só os dois veem; um terceiro não recebe ao vivo nem no histórico; um teste automático confere o que o servidor envia a cada assento | ✓ VERIFIED | Events leave the room in two places only: `fanOutEvents` (`TableRoom.ts:1402`, the only sender of `type: "events"`; `broadcast` excludes that type at compile time) and `readVisible` (`:1427`), both filtered by core `visibleTo`. `leak.test.ts` ran here and passed: raw frames and raw bodies of GM, author, recipient, third player and a GM of another table, over 8 read paths and both channels, with a second canary for the edit, after hibernation and after a seat moved. It has positive controls and tests that prove the matrix fails on a wrong status, a missing marker or a leak. CI runs it (`ci.yml` → `npx vitest run`). Smoke: the third device got nothing in production. Human: "Fiz todo o bloco de 1 a 3, deu tudo certo" |
| 2 | Qualquer participante escreve OOC, com visual mais discreto; o autor edita a própria mensagem e todos veem "editada" | ✓ VERIFIED | `can` gives `post:ooc` to both roles. `ConversationItem`: no avatar, type label or balloon, text at 14/20. `editRefusal` accepts only the author, GM included; the edit is a new row and the original stays. `EditedMark` shows for everybody who got the message. `edits.test.ts`, `conversation.test.ts`, `ConversationPanel.test.tsx`, `EditBox.test.tsx` and `VersionsDialog.test.tsx` ran here and passed. Human: blocks 2 and 3 |
| 3 | O mestre abre e encerra um capítulo que dura mais de um dia, e o feed mostra onde cada um começa e termina | ✓ VERIFIED | Only the commands `openChapter`, `closeChapter` and `reopenChapter` write `opened_at`/`closed_at`; the single alarm of the room only sweeps presence, so nothing closes a session by time. Start, end and reopening lines carry date and time; the earlier end line stays (`rows.test.ts`, `chapters.test.ts`). Human: a session left open from one day to the next, block 7, "Tudo certo" |
| 4 | Depois de derrubar a rede, suspender o notebook ou reiniciar o servidor, o app recupera tudo, sem duplicar nem pular | ✓ VERIFIED | The cursor moves to `scannedThrough`, never by looking for gaps; live frames move it only after the sync of that socket finished; events merge by `seq`. Ran here: `sync.test.ts` ("the one who dropped ends like the one who did not", 6 scenarios with pages of 3, 4 and 200 rows), the same in `TableScreen.test.tsx` on the rendered lists, `socket.test.ts`, and `catchup.test.ts` on real Durable Objects, also after an eviction that closes the sockets. Human: Wi-Fi off and laptop asleep, block 4 (covered). The deploy during the conversation was an optional line of the script; the automated restart test carries that part |
| 5 | Teste em dois computadores: um iniciante recupera, sem ajuda, o próprio assento com o código do mestre | PASSED (override) | Works: one transaction moves the seat, deletes the tickets and closes the old sockets with 4001 (`recovery.test.ts`, ran here). Human: "Ele não precisou de nada de ajuda em nenhuma parte do app". Override: he is not a beginner; accepted by the author on 2026-12-27 |

**Score:** 5/5 (0 present but behavior-unverified).

### Plan must-haves (183 truths across 02-01 to 02-16)

| Group | Truths | Result | Notes |
|-------|--------|--------|-------|
| 02-01, 02-06, 02-07 sessions | 40 | 39 verified, 1 override | One open session at most, numbers with no gap, revisions in the same transaction, 409 for any session but the last. Room migration v4 has not changed since 02-01 (plan 02-13 added a Directory v3, not a room change). Override: the "⋯" menu of 02-06 |
| 02-02, 02-04, 02-09 visibility and whispers | 38 | 38 verified | An empty recipient list is the only way to "Todos"; when everybody chosen left the destination is `blocked`, never the table (`labels.ts`, `Composer.test.tsx`) |
| 02-03, 02-12 Conversa and unread | 21 | 21 verified | The cursor of a seat is in its own reads only; the leak test uses it as a canary |
| 02-05, 02-08 catch-up and paging | 21 | 21 verified | 1,000 missing events catch up, 1,001 reload; pages of 50 against 51 rows; hidden rows never counted in `hasMore` |
| 02-10, 02-11 edits and versions | 23 | 23 verified | Audience, type and chapter copied in SQL from the original; a hidden message answers the same 404 as one that does not exist |
| 02-13, 02-14, 02-15 seat recovery | 30 | 30 verified | Works once, 24 h exact, GM seat refused as target and as caller, other tables untouched, 410 `seat_moved` from every route |
| 02-16 release and two computers | 10 | 8 verified, 2 overrides | Overrides: beginner, and the session of about 1,000 messages |

Phase 2.2 changed colors, sizes and the tab bars on purpose. Where `02.2-UI-SPEC.md` replaced a measure or a color of these plans, the new contract was used and nothing was counted against Phase 2.

### Backstop truths (10)

| Truth | Evidence | Status |
|-------|----------|--------|
| 02-05 who dropped equals who did not; 02-07 rail timings and focus; 02-09 the five whispers of the GM; 02-10 counter at 8,100; 02-11 someone else's edit moves nothing | Named tests, run here: `sync.test.ts`, `TableScreen.test.tsx`, `ChapterRail.test.tsx` (fake timers), `StoryTabs.test.tsx`, `EditBox.test.tsx` | ✓ VERIFIED |
| 02-03 a 300-character URL in an 8,000-character message, 320px column | Measured here in headless Edge: content width equals box width, no element outside | ✓ VERIFIED |
| 02-04 six 32-character names in the whisper sentence, 720px and 320px | Measured here: no overflow at 720, 400 and 320px; "Responder em sussurro" on the line below | ✓ VERIFIED |
| 02-07 60-character title in the 280px list | Measured here: 2 lines with an ellipsis, pencil 44px and inside, badge below | ✓ VERIFIED |
| 02-09 the line "estão sussurrando" with six long names | Measured here: no overflow at 720 and 400px, "Ver" on the next line | ✓ VERIFIED |
| 02-11 an 8,000-character version with a 300-character word, 560px dialog | Measured here: no horizontal scroll | ✓ VERIFIED |

The five layout truths were measured again because the font changed (Quicksand, 02.2-11) after the plans measured them. The page was a throwaway file outside the repository, with the class names copied from the components and the CSS and font of the current build. It proves the wrapping, not the whole screen, and it ran in Edge, not in the installed app.

### Prohibitions (must-NOT, 20)

| Plan | Prohibition | Tier | Disposition |
|------|-------------|------|-------------|
| 02-01 | No session opens or closes on its own | judgment | Holds: only GM commands write it; the only alarm sweeps presence. The author left a session open overnight and it was still open |
| 02-02 | No event row outside `fanOutEvents` and `readVisible` | test | Enforced: `leak.test.ts`; the other queries on `events` are `headSeq` and the caller's own retry lookup |
| 02-03 | Conversa never mixed into the story | test | Enforced: `conversation.test.ts` "never mixes the two channels", `ConversationPanel.test.tsx` |
| 02-04 | Destination never goes to Todos on its own | test | Enforced: `Composer.test.tsx`, `labels.test.ts` "is blocked, never the table" |
| 02-04 | No hint of a hidden whisper on a player's screen | test | Enforced: `WhisperFrame.test.tsx` "leaves no row, counter or text", `chapters.test.ts` "no hint of another" |
| 02-04 | A player is told that the GM reads whispers | test | Enforced: `RecipientPicker.test.tsx`, `labels.test.ts` |
| 02-05 | Never says how much was missed | test | Enforced: `ConnectionBanner.test.tsx` "never how much was missed" |
| 02-06 | The request for the next session goes only by a click | test | Enforced: `StoryNotice.test.tsx` |
| 02-07 | A closed session stays readable for everybody | test | Enforced: `chapters.test.ts`, `TableScreen.test.tsx` "a player rereads Sessão 1" |
| 02-09 | No whisper text in the GM's "História" | test | Enforced: `StoryTabs.test.tsx`, `rows.test.ts` "carries none of the text" |
| 02-09 | Players never learn whether the GM read a whisper | judgment | Holds by construction: the record is in the GM's own browser storage (`useSeenWhispers`, `prefs.ts`), no route receives it, and the cursor of the Conversa never leaves its seat (leak test) |
| 02-10 | No silent edit | test | Enforced: `edits.test.ts` "the original as it was" |
| 02-10 | An edit never changes who can read | test | Enforced: `edits.test.ts` "takes only the text", "its edit keeps the audience" |
| 02-11 | Versions open to everybody who got the message | test | Enforced: `VersionsDialog.test.tsx`, `edits.test.ts` |
| 02-12 | Nobody learns what a person has read | test | Enforced: `leak.test.ts` "Ana's cursor is in her own reads" |
| 02-13 | A seat never moves without the table seeing it | test | Enforced: `seat.recovered` in the same transaction; `recovery.test.ts`, `ConversationPanel.test.tsx` |
| 02-13 | The code reaches nothing outside this table | test | Enforced: `recovery.test.ts` "never touches the person's other tables" |
| 02-14 | A live code is never replaced after a failed load | test | Enforced: `RecoveryDialog.test.tsx`, `ParticipantsPanel.test.tsx` |
| 02-15 | The move is not told as a lost connection | test | Enforced: `TableScreen.test.tsx` "the state takes the place of the feed", `socket.test.ts` |
| 02-16 | No help during the recovery test | judgment | Resolved by the author: no help was given or needed |

### Required Artifacts

`verify.artifacts`: 44 of 44 exist and are substantive, all 16 plans. The main ones, checked by reading:

| Artifact | Status | Details |
|----------|--------|---------|
| `apps/server/src/rooms/TableRoom.ts` (1589 lines) | ✓ VERIFIED | Every method that acts for a device goes through `memberOf`; every read of events through `readVisible` |
| `packages/core/src/{visibility,chapters,edits,sync,unread,recovery,revision}.ts` | ✓ VERIFIED | Pure rules, used by the server and the client |
| `apps/server/src/http/routes/{tables,chapters,recovery,invites}.ts` | ✓ VERIFIED | Behind the device gate; only the preview and the ticketed socket are public |
| `apps/desktop/src/services/{sync,socket}.ts`, `store/tableSlice.ts` | ✓ VERIFIED | One sync per socket opening; answers for another table are dropped |
| `apps/desktop/src/features/{chapters,conversation,edit,feed,recovery,whisper}` | ✓ VERIFIED | Rendered from `TableScreen` and `JoinScreen` |
| `apps/server/test/{leak,catchup,migration,socket-inbound}.test.ts`, `scripts/smoke.mjs` | ✓ VERIFIED | Substantive; the smoke has 27 checks |

### Key Link Verification

`verify.key-links` confirmed 31 of 33; the other two were checked by hand (first two rows).

| From | To | Via | Status |
|------|----|-----|--------|
| `TableRoom.ts` | `visibility.ts` | `visibleTo(event, viewer)` in `fanOutEvents` and `readVisible` (the tool could not run the pattern) | WIRED |
| `ChapterList.tsx` | `GET /chapters/:number/events` | `onChoose` → `ChapterRail.onShowChapter` → `TableScreen.goToChapter` → `showChapter` → `getChapterPage` (the thunk is called two components up) | WIRED |
| `socket.ts` | `sync.ts` | `beginSync` on every open, `stopSync` on close, error and restart | WIRED |
| `useMessageSender.ts` | `POST /messages` | `resolveRecipients` decides `to`, or blocks | WIRED |
| `EditBox.tsx` | `POST /messages/:seq/edits` | `editMessage` | WIRED |
| `useConversationRead.ts` | `POST /read-cursor` | `markConversationRead`, debounced, retried and flushed when hidden | WIRED |
| `routes/invites.ts` | `TableRoom.redeemCode` and `Directory.moveMembership` | join route | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| `FeedList` | `feed.story` | `SELECT … FROM events` through `readVisible` + socket | Yes | ✓ FLOWING |
| `ConversationPanel` | `feed.conversation` | the same, `chapter_number IS NULL` | Yes | ✓ FLOWING |
| `ChapterRail`, `ChapterList` | `feed.chapters` | table `chapters` with its revision | Yes | ✓ FLOWING |
| `UnreadPill` | `conversationCursor`, `unreadBase` | `read_cursors` + count over `readVisible` | Yes | ✓ FLOWING |
| `VersionsDialog` | versions | `GET /messages/:seq/versions` | Yes | ✓ FLOWING |
| `RecoveryDialog` | active code | table `recovery_codes` | Yes | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Leak matrix, catch-up, migration | `npx vitest run` on 3 server files | 43 passed | ✓ PASS |
| Recovery, edits, sessions, Conversa, inbound frames, sync, socket, GM tabs | `npx vitest run` on 9 files | 247 passed | ✓ PASS |
| Table screen, whispers, composer, edit, recovery and join screens, core sync and visibility, messages, sockets | `npx vitest run` on 20 files | 530 passed | ✓ PASS |
| Types and lint | `npm run typecheck`, `npm run lint` | exit 0 | ✓ PASS |
| Five layout backstops with the current CSS and font | headless Edge, throwaway page | no overflow | ✓ PASS |
| Whole suites, `smoke:prod` | not run here, by instruction | reported green by the orchestrator | ? SKIP |

### Probe Execution

No `scripts/*/tests/probe-*.sh` exists and no plan declares one. Not applicable.

### Requirements Coverage

| Requirement | Source Plans | Status | Evidence |
|-------------|--------------|--------|----------|
| ACCS-05 recuperar o assento em outro aparelho | 02-13 to 02-16 | ✓ SATISFIED | Criterion 5; `recovery.test.ts`; block 5 |
| ACCS-06 o servidor só envia o que o assento pode ver | 02-02, 02-04, 02-05, 02-07, 02-08, 02-10, 02-11, 02-13, 02-15, 02-16 | ✓ SATISFIED | Criterion 1; `leak.test.ts` |
| FEED-03 OOC, mais discreto e fora do diário | 02-03, 02-06, 02-08, 02-12, 02-16 | ✓ SATISFIED | Type `ooc` with no chapter, so the journal of Phase 7 can leave it out; block 3 |
| FEED-04 sussurrar para um ou mais; só eles e o mestre veem | 02-04, 02-09, 02-16 | ✓ SATISFIED | 1 to 6 recipients checked by the room; block 2 |
| FEED-05 editar a própria mensagem, marcada; rolagens nunca | 02-10, 02-11, 02-16 | ✓ SATISFIED | Closed list `EDITABLE_TYPES`; there is no delete command. Rolls arrive in Phase 3 and must stay out of that list |
| FEED-06 abrir e encerrar sessões de vários dias | 02-01, 02-02, 02-06 to 02-08, 02-16 | ✓ SATISFIED | Criterion 3; block 7 |
| FEED-08 recuperar tudo ao reconectar | 02-05, 02-11, 02-16 | ✓ SATISFIED | Criterion 4; block 4 |

No orphaned requirement: REQUIREMENTS.md maps exactly these 7 IDs to Phase 2. All seven "Complete" marks are true.

### Anti-Patterns Found

| File | Pattern | Severity | Impact |
|------|---------|----------|--------|
| `apps/`, `packages/`, `scripts/` | TBD/FIXME/XXX/TODO/HACK | none | The matches are test constants named `*_PLACEHOLDER`, the "XXX-XXX" code format and one font file |
| server, core | `Math.random`, timers in the room | none | Randomness from `crypto`; one alarm |

### Notes (not gaps)

- **The last Phase 2 fixes are not published.** `8292af9`, `c033a04` and `8265688` came after `origin/master` (`308b8a0`) and touch only the client. The production smoke therefore covers the server, not these three; they have their own tests. The server and `@rpg/core` have not changed since the tested deploys.
- **IN-01** (02-REVIEW-FIX-10-16): a recovery or invite code can look active to the GM after the Directory released it, if the answer is lost right after the commit. It opens nothing. Backlog.
- **IN-03**: a device that lost its only table starts on the welcome screen with no explanation, as the UI-SPEC says. It probably explains "a mesa sumiu" (item 5.6), not confirmed. Accounts replace this flow in Phase 3.1.
- **A read cursor that fails while the Conversa is leaving the screen is still lost.** The effect is a count that comes back, never a lost message.
- **Known and accepted:** gaps in `seq` are visible in developer tools (D-04); a closed session opens at its beginning; a session of about 1,000 messages was not measured.
- **The leak matrix covers the read paths listed in `READ_PATHS`.** A new path (Phase 2.1 replies, Phase 3 rolls) has to be added there by hand, or it is not tested.
- **`02-SECURITY.md`** lists open items below its blocking threshold. The medium one, a device token that never expires, goes to Phase 3.1.
- **Rate-limit tests can fail when a run crosses the turn of a minute** (`deferred-items.md`). It is the test runtime, not the product.

### Human Verification Required

None. The end-of-phase `<human-check>` items of plans 02-01 to 02-15 are either in the blocks and extras the author answered (blocks 1 to 8, E1 to E7) or are the layout cases measured above.

### Gaps Summary

No gaps. The five success criteria and the seven requirements are backed by code that is present, wired and tested, and by the two-computer test. The part that matters most, what each seat receives, has one rule, two exits and a test that reads raw bytes and fails when it cannot see what it should. Three must-haves pass by an override the author had already decided: the friend is not a beginner, the "⋯" menu now belongs to everybody, and a session of about 1,000 messages was not measured.

---

_Verified: 2026-12-27T08:57:00Z_
_Verifier: Claude (gsd-verifier)_
