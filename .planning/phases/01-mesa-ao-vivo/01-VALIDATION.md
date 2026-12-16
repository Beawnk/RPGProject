---
phase: 1
slug: mesa-ao-vivo
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-15
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Source: `01-RESEARCH.md` § Validation Architecture. Versions follow CONTEXT D-29 (Vitest 5 + `@cloudflare/vitest-plugin`, cooldown pins).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 5 (root `test.projects`); `@cloudflare/vitest-plugin` for `apps/server`; jsdom + Testing Library for `apps/desktop`; plain Vitest (node) for `packages/core` |
| **Config file** | none — Wave 0 creates `vitest.config.ts` (root), `packages/core/vitest.config.ts` and `apps/server/vitest.config.ts` (plan 01-01), and the `test` block inside `apps/desktop/vite.config.ts` (plan 01-02; there is no separate desktop vitest config file) |
| **Quick run command** | `npx vitest run --project <workspace touched>` (core < 5 s) |
| **Full suite command** | `npm run typecheck && npm run lint && npx vitest run` |
| **Estimated runtime** | ~60 seconds (workerd startup dominates) |

---

## Sampling Rate

- **After every task commit:** Run `npx vitest run --project <workspace touched>`
- **After every plan wave:** Run `npm run typecheck && npm run lint && npx vitest run`
- **Before `/gsd-verify-work`:** Full suite green, CI green (including the Windows NSIS artifact), deployed Worker smoke-tested, then the two-computer UAT
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

Filled by the planner/executor per task. Requirement → test map from research:

| Req ID | Behavior | Test Type | Automated Command | File Exists | Status |
|--------|----------|-----------|-------------------|-------------|--------|
| ACCS-02 | Invite code alphabet, normalization, format `XXX-XXX`, unbiased generator; `inviteStatus` ok/expired/revoked/full | unit (core) | `npx vitest run --project core invite` | ❌ W0 | ⬜ pending |
| ACCS-02 | GM creates, regenerates, revokes; non-GM cannot; preview returns only `{tableName, gmName, status}`; join with expired/revoked/unknown returns the right error code | integration (workerd) | `npx vitest run --project server invites` | ❌ W0 | ⬜ pending |
| ACCS-03 | Device created with name only; join adds `player` seat + one `member.joined` event; rejoin idempotent; 7th player rejected `table_full` (incl. concurrent joins) | integration | `npx vitest run --project server join` | ❌ W0 | ⬜ pending |
| ACCS-04 | Browser token persists across reloads; app token in Credential Manager | unit (jsdom) + manual | `npx vitest run --project desktop platform` | ❌ W0 | ⬜ pending |
| ACCS-07 | Presence from sockets; connect/close updates; stale drops; never written to `events` | unit + integration | `npx vitest run --project server presence` | ❌ W0 | ⬜ pending |
| FEED-01 | GM posts `narration`; player gets `forbidden` | unit + integration | `npx vitest run --project core seats` / `--project server messages` | ❌ W0 | ⬜ pending |
| FEED-02 | Player posts `action`/`speech`; GM cannot (D-09); 8,000 ok / 8,001 rejected; whitespace-only rejected; same `clientCmdId` returns same event | unit + integration | `npx vitest run --project server messages` | ❌ W0 | ⬜ pending |
| FEED-07 | Broadcast after insert; `mergeEvents` dedupes; user text rendered as text; line breaks kept | integration + component | `npx vitest run --project desktop feed` | ❌ W0 | ⬜ pending |
| FEED-07 | Composer: Enter sends, Shift+Enter newline, IME does not send; counter thresholds 6.400/8.000 with `aria-invalid` | component | `npx vitest run --project desktop composer` | ❌ W0 | ⬜ pending |
| PLAT-03 | Same `dist/` served by the Worker; `/api/*` reaches Hono; CORS from `http://tauri.localhost` allowed, others refused | integration + manual | `npx vitest run --project server cors` | ❌ W0 | ⬜ pending |
| PLAT-06 | Every `ErrorCode` has a pt-BR string; no literal JSX text (ESLint); `lang="pt-BR"`; CSP contains the `SERVER_URL` host | unit + lint | `npx vitest run --project desktop strings && npm run lint` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

### Plan/task → automated command (filled by the planner, 2026-12-15)

| Task | Requirement(s) | Automated command |
|------|----------------|-------------------|
| 01-01 T1 | (dependency gate) | — (checkpoint:decision, gate blocking-human; writes `01-DEPENDENCIES.md`) |
| 01-01 T2 | ACCS-03, PLAT-06 | `npm run check:pins && npx vitest run --project core && npx vitest run --project server tables && npx tsc -p packages/core && npx tsc -p apps/server` |
| 01-02 T1 | PLAT-03, ACCS-04 (web) | `npx vitest run --project desktop platform && npm run typecheck && npm run build && npm run check:skeleton && npm run check:pins` |
| 01-02 T2 | PLAT-06 | `npx vitest run --project desktop strings CreateScreen && npm run typecheck && npm run lint && npm run check:pins` |
| 01-03 T1 | ACCS-04, PLAT-03, PLAT-06 | `npx vitest run --project desktop config && npx vitest run --project server cors && cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml` |
| 01-03 T2 | PLAT-03 | node check of `.github/workflows/ci.yml` steps |
| 01-03 T3 | PLAT-03, ACCS-04 | — (human-action; post-checks: curl health/SPA/CORS on the deployed URL) |
| 01-04 T1 | ACCS-02, ACCS-03 | `npx vitest run --project core invite seats && npx vitest run --project server join && npx vitest run --project desktop format` |
| 01-04 T2 | ACCS-02, ACCS-03 | `npx vitest run --project server invites join && npx vitest run --project desktop JoinScreen` |
| 01-05 T1 | ACCS-02 | `npx vitest run --project server invites` |
| 01-05 T2 | ACCS-02 | `npx vitest run --project desktop InviteDialog` |
| 01-06 T1 | FEED-01, FEED-07 | `npx vitest run --project core messages protocol && npx vitest run --project server ws && npx vitest run --project desktop FeedItem` |
| 01-06 T2 | FEED-01, FEED-02 | `npx vitest run --project server messages && npx vitest run --project desktop Composer` |
| 01-07 T1 | FEED-01, FEED-02 | `npx vitest run --project desktop MessageItem initials` |
| 01-07 T2 | FEED-07 | `npx vitest run --project desktop rows FeedList` |
| 01-08 T1 | ACCS-03 | `npx vitest run --project server me.test && npx vitest run --project desktop orderTables StartGate` |
| 01-08 T2 | ACCS-03 | `npx vitest run --project server me.test && npx vitest run --project desktop NameDialog` |
| 01-09 T1 | ACCS-04 | `npx vitest run --project desktop routes/TableScreen.test` |
| 01-09 T2 | ACCS-04 | `npx vitest run --project desktop routes/TablesScreen.test routes/TableScreen.test` |
| 01-10 T1 | ACCS-07 | `npx vitest run --project core presence && npx vitest run --project server presence && npx vitest run --project desktop participants/order ParticipantsPanel` |
| 01-10 T2 | FEED-07 | `npx vitest run --project desktop ConnectionBanner banner Composer` |
| 01-11 T1 | all | `npm run typecheck && npm run lint && npx vitest run && npm run build && npm run smoke:local` (starts and stops its own `wrangler dev`) |
| 01-11 T2 | all | — (human-action: `npm run smoke:prod` + two-computer UAT) |

Filters are substrings of the test file path, chosen so each one matches only the intended file (`me.test`, not `me`, which also matches `messages.test.ts`; `participants/order`, not `order`, which also matches `orderTables.test.ts`).

---

## Wave 0 Requirements

- [ ] Root `package.json` with workspaces, `tsconfig.base.json` (TS `~6.0.3`, explicit `types`), root `vitest.config.ts` with `test.projects` (core + server in plan 01-01 T2; `apps/desktop` added in plan 01-02 T1)
- [ ] `packages/core/vitest.config.ts` (node environment) and first test file (plan 01-01 T2)
- [ ] `apps/server/vitest.config.ts` with `cloudflareTest()`, `apps/server/test/tsconfig.json` with `@cloudflare/vitest-plugin/types` and `wrangler types` output (plan 01-01 T2)
- [ ] `test` block in `apps/desktop/vite.config.ts` (jsdom, `src/test/setup.ts` with jest-dom matchers) (plan 01-02 T1)
- [ ] Root `eslint.config.js` with the pt-BR text guard (plan 01-02 T2)
- [ ] Local-Worker runner `scripts/with-local-worker.mjs` + `npm run check:skeleton` (plan 01-02 T1; reused by `npm run smoke:local` in plan 01-11)
- [ ] CI workflow: lint, typecheck, tests on `ubuntu-latest`; `tauri build` on `windows-latest` with `actions/upload-artifact` (plan 01-03 T2)
- [ ] Dependency install only after the author's approval checkpoint (CONTEXT D-29; plan 01-01 T1)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Token survives closing and reopening the installed app; same seat | ACCS-04 | Needs real WebView2 + Windows Credential Manager | Install the NSIS build, join a table, close and reopen, confirm same participant; `cmdkey /list` shows the `dev.bea.rpgproject` entry |
| Installed production build (not dev) and the web version open the same table on the deployed Worker, all text pt-BR | PLAT-03, PLAT-06 | Production origin `http://tauri.localhost` and CSP only exist in the installed build | Open the same table in the installed app and in a browser at the deployed URL; check CSP console has no violations |
| Two computers: a beginner joins via the web by code, without help, and sends the first action; live both ways; online list correct | All (ROADMAP criteria 4, 5) | Human-observation criterion | Author on installed app, friend on another machine via web; observe without helping |
| Kaspersky / SmartScreen behavior on install and first network use | PLAT-03 | Only exists on real machines | Record what each warning said (feeds Phase 3 install guide) |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (the only tasks without one are the three human gates: 01-01 T1 decision, 01-03 T3 and 01-11 T2 human-action)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (each test file is created by the task that first needs it; the map above names it)
- [x] No watch-mode flags (`vitest run` everywhere)
- [x] Feedback latency < 60s for the per-task `--project` commands; the two end-to-end checks that build the SPA and start workerd (`check:skeleton` in 01-02 T1, `smoke:local` in 01-11 T1) run once per plan and may take longer
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
