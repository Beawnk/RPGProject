---
phase: 01-mesa-ao-vivo
plan: 11
subsystem: release-uat
tags: [smoke-test, readme, deploy, uat, two-computers, beginner, kaspersky, smartscreen, pt-br]
status: complete

requires:
  - "01-02: scripts/with-local-worker.mjs (starts wrangler dev, waits for /api/health, stops only its own process tree)"
  - "01-03: deployed Worker at https://rpgmesa.bsineleck.workers.dev, CI NSIS artifact, manual deploy"
  - "01-04..01-10: invites, live feed, my tables, error states, presence and connection states"
provides:
  - "scripts/smoke.mjs: 12-step end-to-end smoke over real HTTP + WebSocket against any base URL (pt-BR ok:/falhou: lines, exit 1 on first failure, 30 s overall)"
  - "root npm scripts: smoke, smoke:prod (PRODUCTION_SERVER_URL from apps/desktop/src/config.ts), smoke:local (with-local-worker runner)"
  - "README.md in pt-BR (what it is, status, live link, stack, run/test/deploy, monorepo layout, Windows SmartScreen/antivirus note)"
  - "UAT record: Phase 1 goal observed on two computers with a beginner friend against the deployed Worker"
affects: [phase-01-verification, phase-03-install-rehearsal]

actuals:
  tokens: 7500      # chars/4 over scripts/smoke.mjs (8.6k), README.md (4.5k), package.json + FeedList test fix, plus this SUMMARY
  tasks: 2
  commits: 4        # 4c28751, b50d901, 23a3947 (checkpoint record) + final docs commit

tech-stack:
  added: []
  patterns:
    - "Smoke script uses Node built-ins only (global fetch + WebSocket) and reads the production URL from the client config by regex, so there is one source of truth for the server URL"
    - "Each smoke run creates two throwaway devices and one throwaway table in production (accepted, T-11-01)"

key-files:
  created:
    - scripts/smoke.mjs
    - README.md
  modified:
    - package.json
    - apps/desktop/src/features/feed/FeedList.test.tsx

key-decisions:
  - "01-11: Phase 1 two-computer UAT passed with a beginner friend on the deployed Worker; the three solo-checklist findings and the window scrollbar regression were fixed the same day as quick tasks (60365de, d10af01, cbe6b5c, 118a3c9)"
  - "01-11: ratelimits bindings (PUBLIC_LIMITER, MESSAGE_LIMITER) are accepted on the Workers Free plan (closes the 01-04 A3 question; the Directory rate_hits fallback is not needed)"
  - "01-11: Kaspersky put the installer and rpgproject.exe in its restricted group on the author's machine; a friends' install guide (SmartScreen + Kaspersky trust steps) is a follow-up for the Phase 3 install rehearsal"

requirements-completed: [ACCS-02, ACCS-03, ACCS-04, ACCS-07, FEED-01, FEED-02, FEED-07, PLAT-03, PLAT-06]

metrics:
  duration: "Task 1 ~10min (2026-12-17 03:02Z); Task 2 author UAT across 2026-12-17"
  completed: 2026-12-17
---

# Phase 1 Plan 11: Publicar e jogar com um amigo de verdade Summary

End-to-end smoke script (`npm run smoke`, `smoke:local`, `smoke:prod`) plus the pt-BR README, and the Phase 1 goal observed by people: the author on the installed CI build and a beginner friend in the browser on another computer exchanged narration and actions live on the deployed Worker.

## Task 1 (tracer): smoke script + README

Commits: **4c28751** (scripts/smoke.mjs, npm scripts `smoke` / `smoke:prod` / `smoke:local`, README.md), **b50d901** (FeedList test anchored to the current local day; a fixed 2026-12-16 date broke the "Hoje" divider assertion after midnight).

The smoke prints one pt-BR line per step; all 12 must be `ok:`:

1. dois aparelhos criados (mestre e jogador)
2. mesa criada
3. convite gerado
4. a prévia mostra a mesa e o convite válido
5. o jogador entrou na mesa com o código
6. os dois leem a mesa e têm um lugar nela
7. os dois estão conectados ao vivo
8. a lista de quem está na mesa mostra os dois
9. a narração do mestre chegou ao jogador ao vivo
10. a ação do jogador chegou ao mestre ao vivo
11. o jogador fechou e saiu da lista de quem está na mesa
12. teste de fumaça completo

Task 1 verify (`typecheck`, `lint`, `vitest run`, `build`, `smoke:local`) passed when Task 1 was committed. The exact local console output was not kept in the checkpoint record; the same 12 steps then passed in production (below), which is the stronger check.

## Task 2: deploy, install and the two-computer test (author, 2026-12-17)

### Deploy and production smoke

| Check | Result |
|-------|--------|
| `npm run deploy` | Done several times on 2026-12-17. Latest Worker version `427caf57-a000-426f-bf53-14d66bf1a786` |
| ratelimits bindings on Free plan | `PUBLIC_LIMITER` and `MESSAGE_LIMITER` accepted by the deploy (resolves 01-04 assumption A3) |
| `npm run smoke:prod` | All 12 steps `ok:` after every deploy |
| Push / CI | Pushed to origin/master (HEAD 1913ce7); CI green on every push |
| Installer | CI artifact `mesa-de-rpg-windows-nsis` downloaded and installed |
| Read-only re-check by Claude (2026-12-17 20:31Z) | `curl https://rpgmesa.bsineleck.workers.dev/api/health` → `{"ok":true}`; `gh run list --limit 1` → CI `success` on 1913ce7 (run 50149461387) |

### Solo checklist (installed app as GM + browser as player, manual checks from 01-04..01-10)

Everything passed except three items, all fixed and redeployed the same day:

| Found | Fix | Commit |
|-------|-----|--------|
| Feed item 3: two overlapping date tooltips on a message time (native `title` + Radix) | One Radix tooltip; full date for screen readers (quick 261217-hfx; also covers review IN-53) | 60365de |
| Feed item 4: "Novas mensagens" worked but jumped without transition | Smooth scroll to the end, instant with reduced motion | d10af01 |
| A browser tab hidden for a while dropped from presence (Chrome throttles timers in hidden tabs, ping arrived after the 60 s stale limit). The Tauri app did not drop | `PRESENCE_STALE_MS` 150 s and the alarm sweep timed to the oldest socket | cbe6b5c |
| After the review-fix deploy, a window-wide empty scrollbar appeared (sr-only time text escaping the feed scroll container) | `relative` on the time and participant row keeps sr-only text inside its container | 118a3c9 |

### Two computers with a beginner friend (ROADMAP criteria 2, 4, 5)

| Item | Answer |
|------|--------|
| 5a. Author creates a table on the installed app and sends only the invite | Done |
| 5b. Friend enters alone in the browser and sends the first action | Yes. The friend's verdict: "Funcionou muito bem"; "por enquanto a interface está bem amigável". No hesitation point reported |
| 5c. Messages live both ways; online list right | Yes |
| 5d. Same participant after closing and reopening | Yes, both (confirmed by the author on 2026-12-17) |
| 5e. Any English, error code or confusing text | None reported by the author or the friend (PLAT-06) |
| 6. SmartScreen / antivirus on the friend's machine | No SmartScreen and no antivirus warning: he joined through the browser (confirmed by the author), so the installer was only exercised on the author's machine. Installing on a second machine stays for the Phase 3 install rehearsal |
| 6. Kaspersky on the author's machine | Right after install, Kaspersky (Prevenção de intrusões) put the installer and `rpgproject.exe` in its "grupo restrito". The author moved them to trusted and added the app to trusted applications; after that the app worked |

No item answered "no", so there are **no UAT gaps** for `/gsd-verify-work`.

### Environmental issue (not an app defect)

During the test the author's ISP (Nio) had intermittent trouble reaching Cloudflare: a Node script, `wrangler tail` and Claude itself dropped at the same moments, the speed test was normal and the outage tracker showed spikes for Nio/Cloudflare/Claude. The app recovered on its own every time. Because the drops were more visible in this app than in others, quick 261217-ne4 made the client more tolerant:

- 27185c4: heartbeat tolerates one lost pong (reconnect after 2 missed) and the WebSocket handshake gets 10 s (`connectionTimeout`)
- 7e48bb8: 3 s grace before the connection band and the offline composer appear
- e642b53: action messages in lilac `#E29ED6` (author's request) and the UI contract for the connection grace

Also 514c675: server tests get a 15 s timeout so a busy full-suite run stops timing out.

### Code review of the phase

`01-REVIEW.md` (32 findings) and `01-REVIEW-FIX.md` (16 Critical/Warning fixed, 0 skipped, 360 tests passing at the fix gate). The Info findings (IN-01..IN-09, IN-51..IN-57) stay open for the verifier to weigh; IN-53 (double tooltip) was fixed by 60365de.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] FeedList test bound to the day it was written**
- **Found during:** Task 1 verify
- **Issue:** a fixed 2026-12-16 timestamp made the "Hoje" divider assertion fail once the clock passed midnight
- **Fix:** T0 anchored to the start of the current local day
- **Files modified:** apps/desktop/src/features/feed/FeedList.test.tsx
- **Commit:** b50d901

The UAT fixes (60365de, d10af01, cbe6b5c, 118a3c9, 27185c4, 7e48bb8, e642b53, 514c675) were done outside this plan as GSD quick/fast tasks, recorded in STATE.md "Quick Tasks Completed".

## Follow-ups

- **Friends' install guide** (pt-BR, with screenshots): SmartScreen "Mais informações → Executar assim mesmo" and how to take the app out of Kaspersky's restricted group / add it to trusted applications. Belongs with the Phase 3 install rehearsal (friends install only from Phase 3, with the updater).
- Kaspersky behaviour on friends' machines is still unknown (the friend used the browser).

## Known Stubs

None.

## Threat Flags

None. No new network surface in this plan; the smoke script only calls existing endpoints (T-11-01 accepted). README contains no secrets (T-11-02).

## Self-Check: PASSED

- FOUND: scripts/smoke.mjs, README.md, package.json scripts `smoke` and `smoke:prod`
- FOUND commits: 4c28751, b50d901, 23a3947, 60365de, d10af01, cbe6b5c, 118a3c9, 27185c4, 7e48bb8, e642b53, 514c675
