---
phase: 2
slug: feed-completo-e-segredos-por-assento
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-17
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Source: `02-RESEARCH.md` § Validation Architecture. Task IDs are filled in when the plans exist (`/gsd-plan-phase 2`).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 5.1.2 (root `test.projects`); `@cloudflare/vitest-plugin` 1.11.1 for `apps/server` (real workerd, DOs, WebSockets); jsdom + Testing Library for `apps/desktop`; plain Vitest for `packages/core` |
| **Config file** | root `vitest.config.ts` (projects `packages/core`, `apps/server`, `apps/desktop`); `apps/server/vitest.config.ts` (`testTimeout: 15000`) |
| **Quick run command** | `npx vitest run --project <core\|server\|desktop>` for the area touched |
| **Full suite command** | `npm run typecheck && npm run lint && npx vitest run` |
| **Estimated runtime** | ~60 seconds (workerd startup dominates) |

---

## Sampling Rate

- **After every task commit:** Run `npx vitest run --project <workspace touched>`
- **After every plan wave:** Run `npm run typecheck && npx vitest run`
- **Before `/gsd-verify-work`:** Full suite green, `npm run smoke:local` with the updated script, deploy, `npm run smoke:prod`, then the two-computer UAT
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 02-01-T1 | 02-01 | 1 | FEED-06 | T-02-01-01, T-02-01-03, T-02-01-04, T-02-01-05 | GM opens a chapter, player gets `forbidden`, story post without one gets `no_open_chapter`; each chapter change raises the list revision by 1 and a client never keeps an older or equal revision | unit + integration + desktop | `npx vitest run --project core chapters` / `--project server chapters unknown-table` / `--project desktop tableSlice` | ❌ W0 | ⬜ pending |
| 02-01-T2 | 02-01 | 1 | FEED-06 | T-02-01-02 | Migration v3 → v4 on a room built as v3: story goes to a closed Sessão 1, a system-only table gets no chapter, second run changes nothing | integration + script | `npx vitest run --project server migration` / `npm run smoke:local` / `npm run check:skeleton` | ❌ W0 | ⬜ pending |
| 02-02-T1 | 02-02 | 2 | ACCS-06, FEED-06 | T-02-02-01, T-02-02-02, T-02-02-04 | `visibleTo` matrix (table/whisper × author/recipient/GM/third player); events leave only through the two filtered paths; snapshot by window, one chat per chapter, wire v2 | unit + integration + desktop | `npx vitest run --project core visibility sync` / `--project server chapters ws` / `--project desktop` | ❌ W0 | ⬜ pending |
| 02-02-T2 | 02-02 | 2 | FEED-06, ACCS-06 | T-02-02-03 | Late answers: first snapshot older than a chapters push, lower revision after a title change, known vs new chapter, seat list by revision, one snapshot read for a missing story | unit + integration + desktop | `npx vitest run --project core sync` / `--project server join me migration` / `--project desktop services tableSlice` | ✅ (02-02) | ⬜ pending |
| 02-03-T1 | 02-03 | 3 | FEED-03 | T-02-03-02, T-02-03-03, T-02-03-04 | Both roles post `ooc`, with or without an open chapter; system lines land in the Conversa; story and Conversa never mix | integration + desktop | `npx vitest run --project server conversation` / `--project desktop Conversation TableColumn` | ❌ W0 | ⬜ pending |
| 02-03-T2 | 02-03 | 3 | FEED-03 (IN-01) | T-02-03-01 | Bidi and control characters are stripped, ZWJ emoji kept, names inside `bdi` | unit + desktop | `npx vitest run --project core text commands` / `--project desktop TableScreen` | ✅ (extend) | ⬜ pending |
| 02-04-T1 | 02-04 | 4 | ACCS-06, FEED-04 | T-02-04-01, T-02-04-02, T-02-04-03, T-02-04-05 (accepted) | Leak test (D-26): canary text reaches only allowed seats on every raw socket frame and HTTP body, also after `evictDurableObject`; every read asserted for its exact status and every allowed seat must find the canary, so a failed read cannot pass; recipients that are the author, repeated, inactive, from another table or more than 6 → `invalid_input`; missing `to` → `invalid_input` | unit + integration (workerd) | `npx vitest run --project core visibility` / `--project server leak messages` | ❌ W0 | ⬜ pending |
| 02-04-T2 | 02-04 | 4 | FEED-04 | T-02-04-04, T-02-04-06 | Destination never changes to Todos by itself; a change of recipients changes the `clientCmdId` | desktop | `npx vitest run --project desktop whisper Composer ConversationComposer` | ❌ W0 | ⬜ pending |
| 02-05-T1 | 02-05 | 5 | FEED-08, ACCS-06 | T-02-05-01, T-02-05-03, T-02-05-05, T-02-05-06 | Catch-up returns exactly the visible missing set; hidden runs advance via `scannedThrough`; no duplicate or missing seq after eviction; a stale page never reverts a newer chapter list; `beginReload` before every reload; one sync per socket opening, stopped on close, error and restart | integration + unit + desktop | `npx vitest run --project server catchup leak` / `--project core sync` / `--project desktop services` | ❌ W0 | ⬜ pending |
| 02-05-T2 | 02-05 | 5 | FEED-08 | T-02-05-02, T-02-05-04 | IN-03: `"ping"` still answered and socket open, also hibernated; any other inbound frame closes it; a refused device stops asking for tickets; more than 1,000 events reloads | integration + desktop | `npx vitest run --project server socket-inbound` / `--project desktop services` | ❌ W0 | ⬜ pending |
| 02-06-T1 | 02-06 | 6 | FEED-06 | T-02-06-01, T-02-06-02, T-02-06-03 | Close and reopen (D-16) only by the GM; only the last closed chapter reopens; each real change raises the chapter revision by 1, a no-op raises nothing | unit + integration + desktop | `npx vitest run --project core chapters` / `--project server chapters catchup` / `--project desktop TableMenu` | ✅ (02-01) | ⬜ pending |
| 02-06-T2 | 02-06 | 6 | FEED-06, FEED-03 | T-02-06-04 | Draft survives the closing; the request for the next session goes out once per click | desktop | `npx vitest run --project desktop StoryNotice Composer composerSlice FeedList` | ✅ (02-01, 02-03) | ⬜ pending |
| 02-07-T1 | 02-07 | 7 | FEED-06, ACCS-06 | T-02-07-01, T-02-07-03 | Chapter page filtered per seat (in the leak matrix); opens at the start or at the end | unit + integration + desktop | `npx vitest run --project server chapters leak` / `--project core sync` / `--project desktop ChapterList` | ✅ (02-01, 02-04) | ⬜ pending |
| 02-07-T2 | 02-07 | 7 | FEED-06 | T-02-07-04 | Rail by hover, click, touch and keyboard, with fake timers | desktop | `npx vitest run --project desktop ChapterRail` | ❌ W0 | ⬜ pending |
| 02-07-T3 | 02-07 | 7 | FEED-06 | T-02-07-02 | Title and next session only by the GM; warning before closing the current one; a title change raises the revision, so a late read cannot bring the old title back (D-35) | unit + integration + desktop | `npx vitest run --project server chapters` / `--project desktop Chapter` | ❌ W0 | ⬜ pending |
| 02-08-T1 | 02-08 | 8 | FEED-06, ACCS-06 | T-02-08-01, T-02-08-03 | Pages by cursor; `hasMore` counts visible rows only; 50 and 51 rows; reading anchor | unit + integration + desktop | `npx vitest run --project server chapters leak` / `--project desktop FeedList scroll` | ✅ (02-01, 02-04) | ⬜ pending |
| 02-08-T2 | 02-08 | 8 | FEED-03, ACCS-06 | T-02-08-01, T-02-08-02 | Conversa pages filtered; live events wait for the last page | unit + integration + desktop | `npx vitest run --project core sync` / `--project server conversation leak` / `--project desktop Conversation` | ✅ (02-03, 02-04) | ⬜ pending |
| 02-09-T1 | 02-09 | 9 | FEED-04 | T-02-09-01 | GM's História never shows the text of a whisper between players; a player has no tab bar; "Nenhum sussurro nesta sessão." only when no page is left in either direction | unit + desktop | `npx vitest run --project core visibility` / `--project desktop rows StoryTabs` | ❌ W0 | ⬜ pending |
| 02-09-T2 | 02-09 | 9 | FEED-04 | T-02-09-02, T-02-09-03 | Counter of unseen whispers kept on the device only, validated on read | desktop | `npx vitest run --project desktop prefs StoryTabs` | ❌ W0 | ⬜ pending |
| 02-10-T1 | 02-10 | 10 | FEED-05, ACCS-06 | T-02-10-01, T-02-10-02, T-02-10-03, T-02-10-04 | Author-only edit, `chapter_closed`, idempotent retry, audience and chapter copied, second canary in the leak test, old pages with the current text; edit rows never take a message's place in a page nor move its cursors | unit + integration | `npx vitest run --project core edits sync` / `--project server edits leak catchup` | ❌ W0 | ⬜ pending |
| 02-10-T2 | 02-10 | 10 | FEED-05 | T-02-10-05 | Edit box: limit, empty text, offline, one at a time, retry with the same id | desktop | `npx vitest run --project desktop edit MessageItem` | ❌ W0 | ⬜ pending |
| 02-11-T1 | 02-11 | 11 | FEED-05, ACCS-06 | T-02-11-01, T-02-11-02, T-02-11-03 | Versions filtered like the original; hidden and missing answer the same | integration + desktop | `npx vitest run --project server edits leak` / `--project desktop edit` | ✅ (02-10) | ⬜ pending |
| 02-11-T2 | 02-11 | 11 | FEED-08, FEED-05 | — | A store that dropped ends equal to one that did not, with message, edit, whisper, closing and opening missed | desktop | `npx vitest run --project desktop edit FeedList services` | ✅ (02-05, 02-10) | ⬜ pending |
| 02-12-T1 | 02-12 | 12 | FEED-03 | T-02-12-01, T-02-12-02, T-02-12-04 | Cursor only moves forward and never reaches another seat; hidden whispers never count; POST preflight from the installed app | unit + integration + desktop | `npx vitest run --project core unread` / `--project server conversation cors leak` | ❌ W0 | ⬜ pending |
| 02-12-T2 | 02-12 | 12 | FEED-03 | T-02-12-03 | Read only when shown, focused and at the end; grouped requests | desktop | `npx vitest run --project desktop Conversation TableColumn TableScreen` | ✅ (02-03) | ⬜ pending |
| 02-13-T1 | 02-13 | 13 | ACCS-05 | T-02-13-02, T-02-13-06, T-02-13-07 | Redeem moves the seat, purges tickets and closes sockets; other tables untouched; exact preview keys | unit + integration + desktop | `npx vitest run --project core recovery` / `--project server recovery invites` / `--project desktop JoinScreen` | ❌ W0 | ⬜ pending |
| 02-13-T2 | 02-13 | 13 | ACCS-05, ACCS-06 | T-02-13-01, T-02-13-03 (accepted), T-02-13-04, T-02-13-05, T-02-13-08 | GM-only code, GM-device refusal, duplicate seat inactive, expired/used/revoked, `seat_moved` (410) on every call of the old device, a late retry never marks a rejoined device as moved, seat revision bumped, leak matrix with the old (410) and the recovered (200 + canary) device | integration | `npx vitest run --project server recovery leak` | ✅ (02-13) | ⬜ pending |
| 02-14-T1 | 02-14 | 14 | ACCS-05 | T-02-14-02 | S2: every refused code explained before sending; late preview of another code ignored; no rename without "Trocar nome" | desktop | `npx vitest run --project desktop JoinScreen strings` | ✅ (02-13) | ⬜ pending |
| 02-14-T2 | 02-14 | 14 | ACCS-05 | T-02-14-01, T-02-14-03 (accepted) | D3: a failed load never offers "Gerar código"; copy, message, validity, cancel with confirmation, errors inside the dialog | desktop | `npx vitest run --project desktop RecoveryDialog` | ❌ W0 | ⬜ pending |
| 02-15-T1 | 02-15 | 15 | ACCS-05, ACCS-06 | T-02-15-01, T-02-15-02, T-02-15-04 | Old device stops by close 4001, ticket 410 or catch-up 410; feed, seats and, for `seat_moved`/`not_member`, drafts, recipients and open edit cleared; token kept | integration + desktop | `npx vitest run --project server recovery` / `--project desktop services openErrorKind TableScreen composerSlice` | ✅ (02-05, 02-13) | ⬜ pending |
| 02-15-T2 | 02-15 | 15 | ACCS-05 | T-02-15-03 | Moved list only for its own device; start screen with the right notice; README warning (D-32) | integration + desktop | `npx vitest run --project server me` / `--project desktop TablesScreen StartGate` | ✅ (extend) | ⬜ pending |
| 02-16-T1 | 02-16 | 16 | ACCS-05, ACCS-06, FEED-03, FEED-04, FEED-05, FEED-06, FEED-08 | T-02-16-02 | Whole phase over real HTTP and WebSocket, with the canary check on a third device | end-to-end script | `npx vitest run` / `npm run smoke:local` | ✅ (extend) | ⬜ pending |
| 02-16-T2 | 02-16 | 16 | ACCS-06, FEED-08 | T-02-16-01, T-02-16-02, T-02-16-03, T-02-16-04 (accepted) | Publication only with the author's approval, then the same smoke in production | checkpoint + script | `npm run smoke:prod` (after the approved deploy) | ✅ (extend) | ⬜ pending |
| 02-16-T3 | 02-16 | 16 | ACCS-05, ACCS-06, FEED-03, FEED-04, FEED-05, FEED-06, FEED-08 | — | Two computers and a beginner (see Manual-Only Verifications) | manual UAT | manual-only (D-24) | — | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

*Task id = plan plus task number (`02-03-T1` = Task 1 of `02-03-PLAN.md`). "❌ W0" = the test file does not exist yet and the task itself creates it, failing first, before the code. There is no separate Wave 0 plan.*

---

## Wave 0 Requirements

Who creates each file: `chapters` (core and server), `migration` (server), the desktop test fixtures and the session-gate updates of existing tests and scripts in 02-01; `visibility`, `sync` (core) and the wire v2 updates of existing tests and scripts in 02-02; `conversation` in 02-03; `leak`, `SeatRecorder`, `READ_PATHS` (with its status and positive-control rules), `postWhisper` and `rawFrames` in 02-04; `catchup`, `socket-inbound` and `catchUpAll` in 02-05; `edits` (core and server) in 02-10; `unread` in 02-12; `recovery` (core and server) in 02-13; `RecoveryDialog` in 02-14.

- [ ] `packages/core/test/visibility.test.ts`, `chapters.test.ts`, `edits.test.ts`, `sync.test.ts`, `unread.test.ts`, `recovery.test.ts`
- [ ] `apps/server/test/leak.test.ts` (helper that records raw frames and raw HTTP bodies per seat), `chapters.test.ts`, `edits.test.ts`, `catchup.test.ts`, `conversation.test.ts`, `recovery.test.ts`, `migration.test.ts`, `socket-inbound.test.ts`
- [ ] Extend `apps/server/test/helpers.ts`: `openChapter`, `postWhisper`, `edit`, `catchUp`, `rawFrames` on `Client`
- [ ] Update existing tests that post story messages without a chapter (`messages.test.ts`, `ws.test.ts`) and that parse v1 frames
- [ ] Update `scripts/smoke.mjs` and `scripts/skeleton-check.mjs` for protocol v2

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Whisper seen only by the right people on real devices | ACCS-06, FEED-04 | Cross-cutting two-computer rule (D-24) | GM whispers to one player; a third participant confirms nothing appears, live or after reopening the table |
| OOC visual and "editada" mark | FEED-03, FEED-05 | Visual check | Post OOC from both roles; edit a message; both computers show the mark |
| Chapter across days | FEED-06 | Real elapsed time | Open a chapter, leave it open overnight, close it next day; feed shows start and end |
| Recovery after network loss, laptop sleep and server redeploy | FEED-08 | Real network and OS sleep | Wi-Fi off, laptop sleep and `wrangler deploy` mid-conversation; no duplicate or missing message |
| Beginner recovers seat unaided | ACCS-05 | Usability with a real beginner | GM generates a recovery code; a beginner uses it on a second computer without help |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
