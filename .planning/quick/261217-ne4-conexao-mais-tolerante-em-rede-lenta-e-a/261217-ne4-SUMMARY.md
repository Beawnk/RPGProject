---
phase: quick-261217-ne4
plan: 01
status: complete
subsystem: desktop-connection
tags: [websocket, partysocket, heartbeat, connection-banner, composer, design-tokens]
requires: []
provides:
  - "pure heartbeatStep(missed, event): reconnect only after MAX_MISSED_PONGS (2) pings in a row without a pong"
  - "connectionTimeout WS_CONNECT_TIMEOUT_MS (10000) on every ReconnectingWebSocket"
  - "droppedAt in the connection slice; grace-aware bannerState / nextBannerChangeAt; pure appearsOnline"
  - "useConnectionView(): one hook with the client clock shared by ConnectionBanner and Composer"
  - "--feed-action #e29ed6 (pink lilac)"
affects: [FEED-07, FEED-02, 01-UI-SPEC, 01-UI-PREVIEW]
tech-stack:
  added: []
  patterns:
    - "Timer-free rule in a pure function (heartbeatStep, appearsOnline), the socket/hook only owns timers"
    - "One shared hook re-renders at every time mark so band and composer flip together"
key-files:
  created:
    - apps/desktop/src/services/heartbeat.ts
    - apps/desktop/src/services/heartbeat.test.ts
    - apps/desktop/src/features/connection/useConnectionView.ts
  modified:
    - packages/core/src/limits.ts
    - apps/desktop/src/services/socket.ts
    - apps/desktop/src/services/socket.test.ts
    - apps/desktop/src/store/connectionSlice.ts
    - apps/desktop/src/features/connection/banner.ts
    - apps/desktop/src/features/connection/banner.test.ts
    - apps/desktop/src/features/connection/ConnectionBanner.tsx
    - apps/desktop/src/features/connection/ConnectionBanner.test.tsx
    - apps/desktop/src/features/composer/Composer.tsx
    - apps/desktop/src/index.css
    - .planning/phases/01-mesa-ao-vivo/01-UI-SPEC.md
    - .planning/phases/01-mesa-ao-vivo/01-UI-PREVIEW.html
decisions:
  - "Heartbeat: reconnect only after 2 pings in a row without a pong; any pong (even late) resets (author, 2026-12-17)"
  - "WebSocket handshake gets 10 s (WS_CONNECT_TIMEOUT_MS) instead of partysocket's 4 s default"
  - "Drops shorter than RECONNECT_GRACE_MS (3 s) show nothing: no band, no 'Conectado de novo.'"
  - "'Enviar' stays on during the 3 s grace (planner decision): sending is HTTP with an idempotent clientCmdId, so no path loses the text"
  - "partysocket minReconnectionDelay stays at its default 3 s (author's option (a), observe in the next test)"
  - "--feed-action is the pink lilac #E29ED6 (author)"
metrics:
  duration: "~25 min"
  completed: 2026-12-17
actuals:
  tokens: 14000
  tasks: 3
  commits: 3
---

# Quick 261217-ne4: conexão mais tolerante em rede lenta e ação em lilás — Summary

Heartbeat que só derruba a mesa depois de 2 pings seguidos sem pong (regra pura `heartbeatStep`), 10 s para o handshake do WebSocket, carência de 3 s antes da faixa "Conexão perdida…" e do compositor offline (um hook compartilhado), e a cor de ação trocada para o lilás rosado `#E29ED6`.

## Tasks

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Heartbeat tolerante (2 pings sem pong) e 10 s para abrir a conexão | 27185c4 | core/limits.ts, services/heartbeat.ts (+test), services/socket.ts (+test) |
| 2 | Carência de 3 s na faixa de conexão e no compositor | 7e48bb8 | connectionSlice.ts, banner.ts (+test), useConnectionView.ts, ConnectionBanner.tsx (+test), Composer.tsx |
| 3 | Ação em lilás rosado, contrato de UI atualizado e gate completo | e642b53 | index.css, 01-UI-SPEC.md, 01-UI-PREVIEW.html |

## What changed and why

**Heartbeat (Task 1).** Before, one ping whose pong missed `PONG_TIMEOUT_MS` (10 s) forced `socket.reconnect()`. Now `heartbeatStep(missed, "pong" | "timeout")` decides: a timeout adds one miss, reaching `MAX_MISSED_PONGS` (2) returns `reconnect: true` and resets the count; any pong, even a late one, resets to 0. `socket.ts` only owns the timers; `stopHeartbeat()` also zeroes the count, so each socket starts clean. Socket tests with fake timers prove: one missed pong keeps the table open, two in a row reconnect exactly once, a late pong in between resets.

**Connection timeout (Task 1).** Every `ReconnectingWebSocket` gets `connectionTimeout: WS_CONNECT_TIMEOUT_MS` (10000) next to `maxEnqueuedMessages: 0`.

**Grace (Task 2).** `droppedAt` records when the latest drop started; "Tentar agora" never moves it and it survives the reopen. `bannerState` returns "none" while `now - droppedAt < RECONNECT_GRACE_MS`, and "reconnected" only after a drop that lasted the grace (droppedAt null counts as long, keeping `connectionChanged("reconnecting")` behaving as before). `nextBannerChangeAt` returns the earliest pending mark (grace end, 30 s, notice end). `appearsOnline` is true when open or inside the grace. `useConnectionView()` holds the client clock and the timer (moved as-is from `ConnectionBanner`) and returns `{ status, banner, online }`; both the band and the composer use it, so they flip at the same instant.

**Color (Task 3).** `--feed-action: #e29ed6`; UI-SPEC palette row, color-family note, the "Enviar" rule and "Estados de conexão" (grace, 30 s counted from the drop or the last "Tentar agora", "Reconectou" only after a shown drop, plus a paragraph on the tolerant connection); the preview's `:root` and "Ação" swatch.

## Findings to keep (partysocket 1.3.0, checked by the planner)

- `connectionTimeout` covers the **handshake only**: partysocket starts the timer after the async URL provider resolves, so the one-time ticket POST is bounded by `REQUEST_TIMEOUT_MS` (15 s) in `api.ts`, not by this timeout. With 4 s, a slow handshake (network answering in up to 3.5 s) timed out **after** the ticket was spent, so every looped attempt cost one ws-ticket (60/min per device) and one WS upgrade on `PUBLIC_LIMITER` (30/min per IP) without ever opening. With 10 s the handshake can finish, so the change **reduces** attempts.
- Backoff unchanged: a socket that closes by itself waits `minReconnectionDelay` 3 s before its first retry (growing ×1.3 up to 10 s); a heartbeat-forced `reconnect()` is immediate. In a total outage that is about 8 attempts in the first minute, then about 6 per minute; attempts that fail at the ticket POST never reach the WS limiter.
- **Dead-link detection now takes up to about 60 s** (two pings 25 s apart + 10 s), was about 35 s. This is the cost of tolerating one lost pong; still well under `PRESENCE_STALE_MS` (150 s), and anything pushed meanwhile returns with the reconnect snapshot (D-11).

## Composer decision: "Enviar" stays on during the grace

Sending never uses the socket: `postMessage` is an HTTP POST through `apiFetch` (aborted after `REQUEST_TIMEOUT_MS`) with an idempotent `clientCmdId`. Success dispatches the event from the HTTP answer (the sender sees it even with the socket down; others get it through their sockets, and the reconnect snapshot merges by `seq`). Failure keeps the text and offers "Tentar de novo" with the same `clientCmdId`, which the server never duplicates. No path loses the message. The offline hint and "Tentar de novo" follow the same grace, so a blip never flashes "Sem conexão". After the grace "Enviar" turns off and the typed text stays.

## Open point for the author (decided: keep the default, observe)

A socket that closes by itself waits partysocket's 3 s `minReconnectionDelay` before retrying, so those drops still show the band after the 3 s grace even on a fast network. The grace hides heartbeat-forced reconnects and quick recoveries. Author's decision of 2026-12-17: option (a), keep the default and observe it in the next test with a friend; lowering `minReconnectionDelay` stays a later option.

## Color pick

`#E29ED6`, pink lilac (author's choice). WCAG 2 contrast measured in the gate: **9.01:1** on `--background #121212` (where the action row sits), **8.19:1** on `--card #1C1C1C`, **7.28:1** on `--secondary #262626`. OKLCH 78.2% / 0.108 / 333°, the same lightness/chroma band as `--feed-speech` (76.3% / 0.097 / 261°) and `--feed-narration` (78.4% / 0.096 / 80°). OKLab distances: 12.3 from speech, 16.5 from narration, 18.0 from `--primary` (the old teal was only 10.9), 19.0 from `--destructive`, 24.9 from `--presence-online`. The three message types still differ without color by icon and written label. No file under `apps/desktop/src`, the spec or the preview still holds the old hex.

## Verification

- `npm run check:pins` ok (4 manifests); `npm run typecheck` ok; `npm run lint` ok.
- `npx vitest run`: **49 files, 400 tests passed** (desktop connection/composer/services: 51 in the Task 2 scope).
- `npx prettier --check` on all changed files: clean.
- No `package.json` or lockfile changes; `apps/server` untouched; no push, deploy or tauri build; `.env`/`.dev.vars` untouched.

## Deviations from Plan

None in the code: plan executed as written.

## Deferred Issues

- **Intermittent server test timeouts under the full parallel run (pre-existing, out of scope).** `test/me.test.ts` "lists the table the device masters…" and `test/messages.test.ts` "lets the GM narrate…" take about 2.9 s each even when the server project runs alone, close to Vitest's 5 s default; in 2 of 5 full runs one or both crossed 5 s (`TestTimeoutError`). `--project server` alone passes 82/82, and 3 full runs passed 400/400. The server and its tests are not touched by this plan. Candidate fix for a later quick task: a per-test or project `testTimeout` for the server workerd pool, or slimming those two tests.

## Known Stubs

None.

## Threat Flags

None: no new endpoint, auth path or schema; the plan's T-ne4-01 (connection timeout and 2-miss rule pinned by tests) and T-ne4-02 (send stays HTTP and idempotent, covered by the composer tests) are in place.

## Candidate note for the vault (Codigo/)

"partysocket `connectionTimeout` does not include the async URL provider (only the handshake); the first retry after a self-close waits `minReconnectionDelay` (3 s), while `reconnect()` is immediate."

## Self-Check: PASSED

- Files: heartbeat.ts, heartbeat.test.ts, useConnectionView.ts exist; all modified files committed.
- Commits: 27185c4, 7e48bb8, e642b53 present in `git log`.
