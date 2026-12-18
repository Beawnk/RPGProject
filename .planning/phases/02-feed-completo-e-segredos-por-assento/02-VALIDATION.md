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
| TBD | TBD | TBD | ACCS-06 | — | `visibleTo` matrix: table/whisper × author/recipient/GM/third/inactive | unit (core) | `npx vitest run --project core visibility` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | ACCS-06, FEED-04 | — | Leak test (D-26): canary text reaches only allowed seats on every socket frame and HTTP body, including after `evictDurableObject` | integration (workerd) | `npx vitest run --project server leak` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | FEED-04 | — | Recipient validation (author, duplicates, inactive, other table's seat, >6) → `invalid_input` | unit + integration | `npx vitest run --project core visibility` / `--project server conversation` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | FEED-03 | — | Both roles post `ooc`, with or without open chapter; system lines land in the Conversa | integration | `npx vitest run --project server conversation` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | FEED-05 | — | Author-only edit, `chapter_closed`, idempotent retry, edit copies audience/chapter, versions endpoint filtered | unit + integration | `npx vitest run --project core edits` / `--project server edits` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | FEED-06 | — | Chapter open/close/reopen (D-16), player `forbidden`, `no_open_chapter`, migration v3→v4 | unit + integration | `npx vitest run --project core chapters` / `--project server chapters migration` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | FEED-08 | — | Catch-up returns exactly the visible missing set; hidden runs advance via `scannedThrough`; no duplicate/missing seq after hibernation | integration + unit + desktop | `npx vitest run --project server catchup` / `--project core sync` / `--project desktop socket` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | FEED-08 | — | IN-03: `"ping"` still answered and socket open; any other inbound frame closes it | integration | `npx vitest run --project server socket-inbound` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | ACCS-05 | — | Recovery: GM-only code, redeem moves seat, old device gets `seat_moved` (410), sockets closed 4001, tickets purged, GM-device refusal, expired/used/revoked | integration + unit + desktop | `npx vitest run --project server recovery` / `--project desktop JoinScreen` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | IN-01 | — | Bidi/control stripping keeps ZWJ emoji | unit | `npx vitest run --project core text` | ✅ (extend) | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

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
