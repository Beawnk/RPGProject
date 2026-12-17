---
phase: quick-261217-hfx
plan: 01
status: complete
subsystem: feed, presence
tags: [a11y, tooltip, scroll, reduced-motion, presence, durable-objects, alarm]
requires: []
provides:
  - "MessageTime with one Radix tip on hover and the full date as sr-only text (IN-53)"
  - "pure scrollBehaviorFor(prefersReducedMotion) in apps/desktop/src/features/feed/scroll.ts"
  - "guarded smooth jump for 'Novas mensagens' in FeedList"
  - "PRESENCE_STALE_MS = 150000 and pure nextSweepAt(sockets, now, staleMs) in @rpg/core"
  - "TableRoom sweep alarm timed to the oldest fresh socket"
affects: [FEED-07, ACCS-07, PLAT-03]
tech-stack:
  added: []
  patterns:
    - "Behavior rule read at click time from matchMedia, decided by a pure tested function"
    - "Ref guards (followed seq, glide in flight) to stop a layout effect from cancelling a smooth scroll"
    - "Single DO alarm scheduled from a pure 'next deadline' function instead of a fixed cadence"
key-files:
  created:
    - apps/desktop/src/features/feed/scroll.test.ts
  modified:
    - apps/desktop/src/features/feed/MessageTime.tsx
    - apps/desktop/src/features/feed/MessageItem.test.tsx
    - apps/desktop/src/features/feed/scroll.ts
    - apps/desktop/src/features/feed/FeedList.tsx
    - apps/desktop/src/features/feed/FeedList.test.tsx
    - .planning/phases/01-mesa-ao-vivo/01-UI-SPEC.md
    - packages/core/src/limits.ts
    - packages/core/src/presence.ts
    - packages/core/test/presence.test.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/test/presence.test.ts
decisions:
  - "Message time is not a Tab stop (author, 2026-12-17): keyboard users read the date from the day divider; screen readers get the full date from sr-only text, which resolves IN-53's keyboard point"
  - "'Novas mensagens' glides with behavior smooth, 'auto' (instant) under prefers-reduced-motion; 'auto' rather than 'instant' because it is valid in every engine and the scroller has no CSS scroll-behavior"
  - "PRESENCE_STALE_MS raised to 150 s for throttled hidden browser tabs; the sweep alarm is timed by nextSweepAt (option a, author 2026-12-17) so the worst case stays near 2.5 min instead of doubling to 5 min"
metrics:
  completed: 2026-12-17
  tasks: 3
  commits: 3
actuals:
  tokens: 9000
  tasks: 3
  commits: 3
---

# Quick 261217-hfx: ajustes do teste manual (dica dupla no horário, rolagem suave, presença em aba oculta) Summary

Three fixes from the author's manual test of phase 1: the message time now shows one Radix tip (no native title) with the full date read by screen readers from sr-only text; "Novas mensagens" glides to the end (instant under reduced motion) through a pure `scrollBehaviorFor` with ref guards against flicker; presence tolerates a throttled hidden browser tab (`PRESENCE_STALE_MS` 150 s) and the room's sweep alarm is timed by a pure `nextSweepAt` so a silent socket drops about 2.5 min after its last sign of life.

## Commits

| Task | Name | Commit |
|------|------|--------|
| 1 | One tooltip on the message time, full date for screen readers (IN-53) | 60365de |
| 2 | "Novas mensagens" glides to the end, instant with reduced motion | d10af01 |
| 3 | Presence tolerates a throttled hidden tab (150 s) with a sweep timed to the oldest socket | cbe6b5c |

Tasks 1 and 2 were committed by an earlier executor that was stopped mid-way; this run reviewed them against their `<verify>`/`<done>` criteria (all pass: feed tests 42/42, desktop typecheck, feed lint, no title/tabIndex in MessageTime, sr-only and aria-hidden present) and confirmed the UI-SPEC edits ("Horário", "Rolagem", "Movimento") were already included in those commits, so no extra UI-SPEC commit was needed.

## What changed

**Task 1 (MessageTime, IN-53).** The `<time>` element lost its native title; the Radix Tooltip with the full pt-BR date is the only tip on hover. Inside the time: the short time ("14:32") as `aria-hidden` and the full date ("15 de dezembro de 2026, 14:32") as `sr-only`. Not focusable, by the author's decision of 2026-12-17: keyboard users read the date from the day divider, and the sr-only text keeps the full date in the screen reader's reading flow, which is what resolves IN-53's "can't be reached by keyboard" point instead of a Tab stop per message.

**Task 2 (FeedList).** `scrollBehaviorFor(true) = "auto"`, `scrollBehaviorFor(false) = "smooth"`, read from `window.matchMedia?.("(prefers-reduced-motion: reduce)")` at click time (missing matchMedia counts as motion allowed). `jumpToEnd` calls `scrollTo({ top: scrollHeight, behavior })`.

**Task 3 (presence).** `PRESENCE_STALE_MS` 60000 -> 150000, with a comment on hidden-tab throttling and the accepted cost. New pure `nextSweepAt(sockets, now, staleMs = PRESENCE_STALE_MS)`: minimum of `lastSeen + staleMs + 1` over open sockets fresh at `now`, null otherwise. `TableRoom.refreshPresence` now returns it; the WebSocket accept path sets the alarm to it only when none is set (an existing alarm is never later than a new socket's stale moment), and `alarm()` reschedules with it, replacing the `getWebSockets().length > 0` check. The `PRESENCE_STALE_MS` import left TableRoom.

## Findings worth keeping

**Alarm finding (Task 3).** The sweep cadence depended on the limit: the room set its alarm to `now + PRESENCE_STALE_MS` and rescheduled every `PRESENCE_STALE_MS`. A socket that went silent right after a sweep was only caught by the sweep after the next one, so the real worst case was about twice the limit (2 min before; a plain bump would have made it 5 min). The author chose option (a) on 2026-12-17: time the single alarm with the pure `nextSweepAt`, so a silent socket is dropped about 150 s after its last sign of life. Side effect: a healthy table wakes the room every ~125-150 s instead of every 60 s (fewer alarm requests on the Free plan), and an empty table has no alarm.

**FeedList pitfall (Task 2) — candidate for a note in the author's vault `Codigo/` folder.** The follow layout effect depends on `[lastSeq, showNew]`, so it also re-ran when the button hid (`showNew` true -> false) and set `scrollTop = scrollHeight` instantly, cancelling the smooth glide. Fix with two refs:
- `followedSeqRef`: the last seq already followed. The effect returns early when it equals `lastSeq`; `jumpToEnd` stores the current seq before hiding the button, so the re-run caused by the flip does nothing. Initial value `undefined`, so the open-at-end still runs on mount even with no events.
- `glidingRef`: "a smooth jump is in flight", set only for a smooth jump that starts away from the end. `handleScroll` ignores in-between frames (not near the end) while it is set, so the button does not flash back and `atBottom` does not flip. It is cleared on reaching the end, by an instant follow in the effect (a message arriving mid-glide follows to the end without the button), by `onScrollEnd` (then the final position is read), and by `onWheel`/`onTouchStart` (the reader took over, so their scrolling counts again at once).

## Verification

- Task 1/2 verify (re-run): `npx vitest run --project desktop apps/desktop/src/features/feed` 42 passed; `tsc -p apps/desktop` ok; `eslint apps/desktop/src/features/feed` ok; greps ok.
- Task 3 RED: core 10 failed / 8 passed; server new reschedule case failed (alarm was `now + 60000`, expected `c + PRESENCE_STALE_MS + 1`). GREEN: core 18/18, server presence 8/8.
- Full gate from the repo root: `npm run check:pins` 0 (4 manifests), `npm run typecheck` 0, `npm run lint` 0, `npx vitest run` 0 — **48 files, 384 tests passed**.
- `git diff --quiet HEAD -- package.json package-lock.json packages/core/package.json apps/server/package.json apps/desktop/package.json` 0: no dependency changes.
- Remaining "60 s"/"minute" mentions in apps, packages and scripts are all the unrelated ones the plan lists (rate limits, WS ticket TTL, with-local-worker start timeout, the "Espere um minuto" string); none refer to presence.

## Deviations from Plan

None in Task 3 — executed as written. One process note: the plan runs as TDD, but each task was committed as a single commit (RED and GREEN together), as the plan's `<done>` asks for "one local commit" per task; RED failures were observed before GREEN in this run.

## TDD Gate Compliance

No separate `test(...)` commits: per the plan, each task is one `fix(quick-261217-hfx)` commit containing both the tests and the implementation. RED was run and seen failing before GREEN for Task 3.

## Threat Flags

None. Task 3 matches T-hfx-01 (nextSweepAt only considers open, fresh sockets, so every alarm is at least 1 ms ahead and none exists for an empty table) and T-hfx-02 (accepted ~2.5 min online for a silently vanished socket).

## Self-Check: PASSED

- Files exist: scroll.test.ts, MessageTime.tsx, FeedList.tsx, limits.ts, presence.ts, TableRoom.ts, both presence tests.
- Commits exist on master: 60365de, d10af01, cbe6b5c.
