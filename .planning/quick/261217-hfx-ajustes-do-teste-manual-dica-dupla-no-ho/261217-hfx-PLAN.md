---
phase: quick-261217-hfx
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - apps/desktop/src/features/feed/MessageTime.tsx
  - apps/desktop/src/features/feed/MessageItem.test.tsx
  - apps/desktop/src/features/feed/scroll.ts
  - apps/desktop/src/features/feed/scroll.test.ts
  - apps/desktop/src/features/feed/FeedList.tsx
  - apps/desktop/src/features/feed/FeedList.test.tsx
  - .planning/phases/01-mesa-ao-vivo/01-UI-SPEC.md
  - packages/core/src/limits.ts
  - packages/core/src/presence.ts
  - packages/core/test/presence.test.ts
  - apps/server/src/rooms/TableRoom.ts
  - apps/server/test/presence.test.ts
autonomous: true
requirements: [FEED-07, ACCS-07, PLAT-03]

estimate:
  tokens: 45000
  raw_tokens: 45000
  tasks: 3
  confidence: low

must_haves:
  truths:
    - "Hovering a message time shows exactly one tip (the Radix Tooltip with the full pt-BR date); the time element has no title attribute any more (review IN-53)"
    - "The message time is not a Tab stop and has no tabIndex or focus ring (author's decision of 2026-12-17): keyboard users get the date from the day divider; the Tooltip is for mouse hover only"
    - "A screen reader reading the feed hears the full date ('15 de dezembro de 2026, 14:32') from a sr-only text inside the time element, while sighted users still see only '14:32' (aria-hidden); this resolves the 'keyboard-unreachable' part of IN-53 instead of focus"
    - "Clicking 'Novas mensagens' glides to the end with scrollTo behavior smooth; under prefers-reduced-motion: reduce it jumps (behavior auto, no CSS scroll-behavior on the scroller); the choice comes from the pure scrollBehaviorFor(), tested with Vitest"
    - "During the glide the button does not come back, the in-between scroll positions do not count as 'scrolled up', and the follow effect does not override the glide with an instant jump; a message arriving mid-glide follows to the end without the button"
    - "After the glide ends (reaching the end, a scrollend event, or the reader taking over with wheel/touch) the usual rules apply again: scrolled up + new message from someone else shows 'Novas mensagens'"
    - "PRESENCE_STALE_MS is 150000 (2.5 min), so a hidden browser tab whose 25 s ping is throttled to about once a minute stays online; a normal close still drops presence at once through webSocketClose"
    - "The room's presence sweep alarm is scheduled for the moment the oldest fresh socket would turn stale (pure nextSweepAt in core), so a laptop that slept shows online for at most about 2.5 min (the cost the author accepted), not up to twice that"
    - "npm run check:pins, npm run typecheck, npm run lint and npx vitest run all exit 0 from the repo root; no package.json or lockfile changes"
  artifacts:
    - path: "apps/desktop/src/features/feed/MessageTime.tsx"
      provides: "single-mechanism timestamp tip on hover, full date for screen readers as sr-only text"
      contains: "sr-only"
    - path: "apps/desktop/src/features/feed/scroll.ts"
      provides: "pure scrollBehaviorFor(prefersReducedMotion) next to isNearBottom"
      contains: "export function scrollBehaviorFor"
    - path: "apps/desktop/src/features/feed/scroll.test.ts"
      provides: "Vitest cases for scrollBehaviorFor and the isNearBottom 80px boundary"
      contains: "scrollBehaviorFor"
    - path: "apps/desktop/src/features/feed/FeedList.tsx"
      provides: "smooth jump from the button with a guard against flicker during the glide"
      contains: "onScrollEnd"
    - path: "packages/core/src/limits.ts"
      provides: "the new stale limit"
      contains: "PRESENCE_STALE_MS = 150000"
    - path: "packages/core/src/presence.ts"
      provides: "pure nextSweepAt(sockets, now, staleMs) next to computePresence"
      contains: "export function nextSweepAt"
  key_links:
    - from: "apps/desktop/src/features/feed/FeedList.tsx"
      to: "apps/desktop/src/features/feed/scroll.ts"
      via: "jumpToEnd calls scrollBehaviorFor with the prefers-reduced-motion media query read at click time"
      pattern: "scrollBehaviorFor\\("
    - from: "apps/server/src/rooms/TableRoom.ts"
      to: "packages/core/src/presence.ts"
      via: "refreshPresence returns nextSweepAt(infos, now); the connect path and alarm() schedule the alarm with it"
      pattern: "nextSweepAt\\("
    - from: "packages/core/src/presence.ts"
      to: "packages/core/src/limits.ts"
      via: "default staleMs = PRESENCE_STALE_MS for computePresence and nextSweepAt"
      pattern: "PRESENCE_STALE_MS"
---

<objective>
Three fixes from the author's manual test of phase 1 on 2026-12-17. Local commits only: no push, no deploy, no tauri build, no new dependency, never touch .env or .dev.vars.

(1) Message time shows two overlapping tips (native title + shadcn/Radix Tooltip). Keep only the Radix Tooltip for mouse hover and keep the full date available to screen readers as sr-only text. This is review item IN-53 in .planning/phases/01-mesa-ao-vivo/01-REVIEW.md ("Each message timestamp shows two tooltips and can't be reached by keyboard"; its suggested fix was a focusable trigger). The author decided on 2026-12-17 against a Tab stop per message: the time is NOT focusable, keyboard users rely on the day divider for the date, and the "keyboard-unreachable" part of IN-53 is resolved by the sr-only full date (read by screen readers in the reading flow) instead of focus.
(2) "Novas mensagens" jumps to the end abruptly. Glide with smooth scrolling, instant under prefers-reduced-motion: reduce. The rule is a pure function tested with Vitest, and the "at the end / show Novas mensagens" logic must not flicker during the glide.
(3) In a hidden browser tab Chrome throttles timers to about one per minute, the 25 s ping arrives late and the TableRoom alarm closes the socket for silence over 60 s (the Tauri app is not affected, the author checked). Raise PRESENCE_STALE_MS from 60 s to 150 s and adjust tests and code comments. Real closes stay immediate via webSocketClose; the author accepted that a laptop that slept shows online for up to 2.5 min.

Purpose: the web fallback (PLAT-03) keeps players online in a background tab (ACCS-07), the feed's catch-up button feels smooth without hurting reduced-motion users (FEED-07), and the timestamp follows the a11y review.

Output: MessageTime with one tip; pure scrollBehaviorFor plus a guarded smooth jump in FeedList; PRESENCE_STALE_MS 150000 with a precise sweep alarm (pure nextSweepAt); updated tests; UI-SPEC lines that describe the time tip, the button and motion brought in line with the author's 2026-12-17 asks.

No tracer task: three independent fixes with no shared end-to-end path; each task is its own vertical slice with its own tests and commit.

Planner findings the executor can rely on (checked 2026-12-17, do not re-research):
- Alarm check asked by the author: the room's sweep alarm DOES depend on the value. TableRoom sets it to now + PRESENCE_STALE_MS on the first socket (fetch, around line 405) and alarm() reschedules it every PRESENCE_STALE_MS while sockets remain (around line 438). A socket that goes silent right after a sweep is only caught by the sweep after the next one, so the real worst case is about twice the limit: 2 min today, and it would become 5 min with a plain bump. To keep the accepted cost at about 2.5 min, Task 3 schedules the alarm for the exact moment the oldest fresh socket would turn stale. Side effect: a healthy table wakes the room about every 125 to 150 s instead of every 60 s, so fewer alarm requests on the Free plan. Nothing else depends on the old value: the desktop client imports only PING_INTERVAL_MS and PONG_TIMEOUT_MS; the other "60 s" mentions in code (rate limits in apps/server/src/http/ratelimit.ts, the WebSocket ticket TTL WS_TICKET_TTL_MS and its comment in apps/server/src/rooms/migrations.ts, ws.test.ts, scripts/with-local-worker.mjs) are unrelated and must stay as they are. Phase-1 plans/summaries that say "60 s" are history: leave them.
- jsdom has no matchMedia and no real scrolling: FeedList.test.tsx already patches scrollHeight/clientHeight/scrollTop on HTMLElement.prototype; Element scrolling with scrollTo must be patched the same way. Setting scrollTop in jsdom does not fire a scroll event.
- Pitfall in FeedList today: the follow layout effect depends on [lastSeq, showNew] and runs again when the button hides (showNew true to false). With a smooth jump that re-run would set scrollTop instantly and cancel the glide. Task 2 must prevent this.
- Precedent in the author's vault: Work/Utils/vue/BackToTop.vue picks behavior with the same rule (reduced motion read at click time, "auto" when reduced, "smooth" otherwise). Task 2 adapts it; "auto" (not "instant") because it is valid in every engine's ScrollBehavior enum (the build also targets safari13) and the scroller has no CSS scroll-behavior, so "auto" is an instant jump.
- @types/react in node_modules has onScrollEnd (React 19.3.1 supports the scrollend event); the Radix Tooltip opens on hover after the provider's 0 ms delay (so tests await it); apps/desktop/src/test/setup.ts already stubs ResizeObserver for Radix in jsdom.
- Vitest project names: core, server, desktop (use --project with a file filter).
</objective>

<execution_context>
@$HOME/.claude/gsd-core/workflows/execute-plan.md
@$HOME/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@.claude/CLAUDE.md
@apps/desktop/src/features/feed/MessageTime.tsx
@apps/desktop/src/features/feed/MessageItem.test.tsx
@apps/desktop/src/features/feed/FeedList.tsx
@apps/desktop/src/features/feed/FeedList.test.tsx
@apps/desktop/src/features/feed/scroll.ts
@apps/desktop/src/components/ui/tooltip.tsx
@packages/core/src/limits.ts
@packages/core/src/presence.ts
@packages/core/test/presence.test.ts
@apps/server/test/presence.test.ts
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: One tip on the message time (hover only) and the full date for screen readers (IN-53)</name>
  <files>apps/desktop/src/features/feed/MessageTime.tsx, apps/desktop/src/features/feed/MessageItem.test.tsx, .planning/phases/01-mesa-ao-vivo/01-UI-SPEC.md</files>
  <read_first>.planning/phases/01-mesa-ao-vivo/01-REVIEW.md item IN-53 (lines 687-694); eslint.config.js appTextGuard (no JSX text with letters, no literal title/aria-label)</read_first>
  <behavior>
    - The time element in a rendered MessageItem has no title attribute, no tabindex attribute, and keeps dateTime as the ISO string of createdAt
    - It contains an aria-hidden span with formatTime(createdAt) ("14:32") and a sr-only span with formatFullDateTime(createdAt) ("15 de dezembro de 2026, 14:32")
    - userEvent hover() on the time yields exactly one role "tooltip" element (one tip, not two), whose text is the full date
  </behavior>
  <action>
Author's decision of 2026-12-17: no Tab stop per message. The Radix Tooltip serves mouse hover only; keyboard users rely on the day divider for the date; screen readers get the full date from sr-only text. That sr-only text is what resolves the "can't be reached by keyboard" part of IN-53, instead of making the time focusable.

RED first: in MessageItem.test.tsx replace the case "shows HH:MM with the full pt-BR date in the title and an ISO dateTime" with cases for the behavior above (use userEvent.setup() and await findAllByRole for the tooltip, since Radix opens it after the provider's 0 ms delay on hover; assert the list has length 1 and its text is the full date). Do not add focus or Escape tests. Run it and see it fail against the current component.

GREEN, in MessageTime.tsx:
1. Remove the native title attribute from the time element. Keep TooltipProvider, Tooltip, TooltipTrigger asChild and TooltipContent with the full date exactly as they are (the local provider stays: its docstring explains it lets a message render on its own in tests; removing it is out of scope).
2. Do not make the time element focusable: no tab-order attribute, no focus-ring classes. Its className stays the current text-sm text-muted-foreground. No inline style.
3. Inside the time element render two spans: the short time (formatTime) with aria-hidden true, and the full date (formatFullDateTime, already computed as full) with the Tailwind sr-only class. Both texts come from expressions, so the appTextGuard lint rule stays happy. Reason: without the title, browse-mode screen readers would only hear "14:32"; the sr-only text keeps the full date in the reading flow.
4. Update the component docstring: the full date lives in the Tooltip on hover (one mechanism, IN-53); the time is intentionally not a Tab stop (author, 2026-12-17), keyboard users read the date from the day divider, and screen readers read the full date from the sr-only text. In comments, do not spell out the JSX names of the removed tip attribute or of the tab-order attribute (the verify step greps the file for both).

UI-SPEC, scoped Edit only: in .planning/phases/01-mesa-ao-vivo/01-UI-SPEC.md, section "Horário e divisória de dia" (around line 319), replace the words that put the full date "no `title`/Tooltip" with: full date only in the Tooltip on mouse hover (one tip, no native title); the time is not a Tab stop, keyboard users get the date from the day divider; screen readers read the full date from a hidden text (author, 2026-12-17, review IN-53). Keep the rest of the line.

Commit (local only): fix(quick-261217-hfx): one tooltip on the message time, full date for screen readers.
  </action>
  <verify>
    <automated>cd S:/Documentos/Code/RPGProject && npx vitest run --project desktop apps/desktop/src/features/feed/MessageItem.test.tsx apps/desktop/src/features/feed/FeedItem.test.tsx apps/desktop/src/features/feed/FeedList.test.tsx && npx tsc -p apps/desktop && npx eslint apps/desktop/src/features/feed && ! grep -n "title=" apps/desktop/src/features/feed/MessageTime.tsx && ! grep -n "tabIndex" apps/desktop/src/features/feed/MessageTime.tsx && grep -q "sr-only" apps/desktop/src/features/feed/MessageTime.tsx && grep -q "aria-hidden" apps/desktop/src/features/feed/MessageTime.tsx</automated>
  </verify>
  <done>The time element has no title and is not focusable; hovering opens exactly one Radix tip with the full date; it carries the short time as aria-hidden text and the full date as sr-only text; MessageItem tests cover hover (one tip) and the screen-reader text; desktop typecheck and lint of the feed folder pass; UI-SPEC "Horário" line matches the author's decision; one local commit.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: "Novas mensagens" glides to the end (instant with reduced motion) without flicker</name>
  <files>apps/desktop/src/features/feed/scroll.ts, apps/desktop/src/features/feed/scroll.test.ts, apps/desktop/src/features/feed/FeedList.tsx, apps/desktop/src/features/feed/FeedList.test.tsx, .planning/phases/01-mesa-ao-vivo/01-UI-SPEC.md</files>
  <read_first>S:/Documentos/Anotações/Obsidian/Work/Utils/vue/BackToTop.vue lines 30-35 (precedent for the behavior rule; adapt, do not copy Vue code)</read_first>
  <behavior>
    - scrollBehaviorFor(true) returns "auto"; scrollBehaviorFor(false) returns "smooth"
    - isNearBottom: exactly 80px from the end is near, 81px is not (the file had no test of its own)
    - FeedList, reduced motion (matchMedia matches): clicking the button calls scrollTo with top = scrollHeight and behavior "auto"; the scroller ends at the end and the button is gone
    - FeedList, motion allowed: clicking calls scrollTo with behavior "smooth"; right after the click the position is unchanged (no instant jump from the follow effect) and the button is gone
    - Mid-glide frames (scroll events at 300 and 500) keep the button hidden; a message from another seat arriving mid-glide does not show the button and follows to the end
    - After the glide is over, scrolling up and receiving a message shows the button again
    - The reader takes over mid-glide (wheel event, or a scrollend event away from the end): their position counts again, so scrolling up plus a new message shows the button
  </behavior>
  <action>
RED first: create scroll.test.ts (pure cases above) and add the FeedList cases above to FeedList.test.tsx; run them and see them fail.

Test plumbing in FeedList.test.tsx: in beforeEach define scrollTo on HTMLElement.prototype (configurable and writable) that records the options it receives and, for any behavior other than "smooth", sets this.scrollTop to options.top like a browser's instant jump; for "smooth" it leaves the position alone so each test drives the glide frame by frame with the existing helper that sets scrollTop and fires a scroll event (rename that helper, for example to scrollReaderTo, so it is not confused with the patched method). Add "scrollTo" to the cleanup list in afterEach. Simulate prefers-reduced-motion per test by stubbing matchMedia on the global (vi.stubGlobal returning an object whose matches answers the reduce query) and call vi.unstubAllGlobals in afterEach; without a stub, jsdom has no matchMedia and the component must treat that as "motion allowed". Update the existing case "keeps the position and shows 'Novas mensagens' when the reader scrolled up": after the click assert the smooth call and the hidden button, then finish the glide by driving the reader to the end. Fire scrollend with fireEvent(element, new Event("scrollend")) and wheel with fireEvent.wheel.

GREEN:
1. scroll.ts: add the pure exported function scrollBehaviorFor(prefersReducedMotion: boolean): ScrollBehavior returning "auto" when true and "smooth" otherwise. Docstring: UI-SPEC "Movimento" (no animation under prefers-reduced-motion); author's ask of 2026-12-17; "auto" is the instant jump here because the scroller has no CSS scroll-behavior (never add a scroll-smooth class to it) and, unlike "instant", it is valid in every engine; same rule as the author's Utils/vue/BackToTop.vue.
2. FeedList.tsx, jumpToEnd: read the reduced-motion preference at click time (not once at mount, so a change in the OS setting applies without reload) with the media query "(prefers-reduced-motion: reduce)" through an optional call on window.matchMedia, treating a missing matchMedia as false. Compute behavior with scrollBehaviorFor and call the scroller's scrollTo with top = scrollHeight and that behavior instead of assigning scrollTop. Keep setAtBottom(true) and setShowNew(false).
3. FeedList.tsx, stop the follow effect from cancelling the glide: add a ref holding the last seq the view already followed (initial value undefined, so the open-at-end behavior still runs on mount even when there are no events). The layout effect returns early when showNew is true, there is no scroller, or that ref already equals lastSeq; otherwise it stores lastSeq in the ref and sets scrollTop = scrollHeight as today (new messages still appear and follow without animation, per UI-SPEC). jumpToEnd stores the current lastSeq in that ref before hiding the button, so the effect run caused by showNew flipping to false does nothing. Keep the effect's deps [lastSeq, showNew] (the existing snap when the reader scrolls back into the 80px zone stays as it is).
4. FeedList.tsx, anti-flicker guard: add a second ref meaning "a smooth jump is in flight", set in jumpToEnd only when the behavior is "smooth" and the reader is not already near the end. In handleScroll: when the guard is set and the position is not near the end, return without touching atBottom or showNew (an in-between frame of the glide); when it is near, clear the guard and run the existing logic. Clear the guard also: in the follow layout effect when it jumps (an instant follow ends any glide), in a new onScrollEnd handler on the scroller that clears it and then runs handleScroll to read the final position (covers a glide that ended away from the end), and in new onWheel and onTouchStart handlers (the reader took over mid-glide, so their own scrolling counts again at once). Refs are only read and written in handlers and effects, never during render (react-hooks v7 refs rule).
5. Update the FeedList docstring with one sentence: the button glides to the end (instant under reduced motion) and in-between positions of that glide never count as "scrolled up".
6. UI-SPEC, scoped Edits only: in section "Rolagem" (around line 324) say the button takes the reader to the end with smooth scrolling (instant with prefers-reduced-motion: reduce) and disappears; in the "Movimento" line (around line 374) add that exception next to the 150ms fades (author, 2026-12-17). Messages still appear without animation.

Commit (local only): fix(quick-261217-hfx): Novas mensagens glides to the end, instant with reduced motion.
  </action>
  <verify>
    <automated>cd S:/Documentos/Code/RPGProject && npx vitest run --project desktop apps/desktop/src/features/feed && npx tsc -p apps/desktop && npx eslint apps/desktop/src/features/feed && grep -q "export function scrollBehaviorFor" apps/desktop/src/features/feed/scroll.ts && grep -q "scrollBehaviorFor(" apps/desktop/src/features/feed/FeedList.tsx && grep -q "onScrollEnd" apps/desktop/src/features/feed/FeedList.tsx</automated>
  </verify>
  <done>scrollBehaviorFor is pure and tested; the button glides with "smooth" or jumps with "auto" under reduced motion; tests prove no instant override after the click, no button during the glide, follow on a mid-glide message, and normal rules after the glide or after the reader takes over; all feed tests, desktop typecheck and feed lint pass; UI-SPEC Rolagem and Movimento updated; one local commit.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 3: Presence tolerates a throttled hidden tab (150 s) with a sweep alarm timed to the oldest socket, then the full gate</name>
  <files>packages/core/src/limits.ts, packages/core/src/presence.ts, packages/core/test/presence.test.ts, apps/server/src/rooms/TableRoom.ts, apps/server/test/presence.test.ts</files>
  <read_first>apps/server/src/rooms/TableRoom.ts lines 375-440 (WebSocket accept and alarm) and 494-525 (refreshPresence); apps/server/test/helpers.ts for connect and the table helpers</read_first>
  <behavior>
    - PRESENCE_STALE_MS equals 150_000
    - computePresence keeps online a socket whose last ping is 120_000 ms old (a hidden tab pinging about once a minute) and drops one whose last ping is PRESENCE_STALE_MS + 1 old
    - nextSweepAt returns null for no sockets and for only non-open sockets
    - nextSweepAt returns the minimum of lastSeen + staleMs + 1 over open sockets that are fresh at now (lastSeen = lastPingAt, or connectedAt when it never pinged)
    - nextSweepAt ignores open sockets that are already stale at now (the room is closing them) and honours a custom staleMs
    - Server: with one socket whose attachment connectedAt is set to c = Date.now() - 100_000 (never pinged), running the alarm reschedules it to exactly c + PRESENCE_STALE_MS + 1
  </behavior>
  <action>
RED first: core and server cases above. In packages/core/test/presence.test.ts also rewrite the cases that hard-code the old limit so they derive from the constant (the case named with 60,001 ms uses PRESENCE_STALE_MS + 1 and drops the number from its name; "uses connectedAt for a socket that never pinged" uses PRESENCE_STALE_MS - 1000 and PRESENCE_STALE_MS + 1; give sockets with a lastPingAt a connectedAt older than that ping, for example NOW - 2 * PRESENCE_STALE_MS). Keep one explicit case with literal numbers (120_000 online) because it documents why the limit is 150 s. In apps/server/test/presence.test.ts add the rescheduling case next to "drops a socket that stopped pinging on the alarm" (runInDurableObject to overwrite the attachment, runDurableObjectAlarm, then read storage.getAlarm()); it must fail with the old 60 s limit (that socket would be stale). Run both files and see them fail.

GREEN:
1. limits.ts: set PRESENCE_STALE_MS to 150000. Rewrite its comment: 2.5 min, because a hidden browser tab (the web fallback, PLAT-03) has its timers throttled to about one per minute, so the 25 s ping can arrive about 60 s apart; a normal close still drops presence at once (webSocketClose), only a socket that vanished silently (a laptop that slept) stays online up to this long; author's decision of 2026-12-17. Leave WS_TICKET_TTL_MS and every other limit untouched.
2. presence.ts: add the pure exported function nextSweepAt(sockets: readonly SocketInfo[], now: number, staleMs: number = PRESENCE_STALE_MS): number | null with the behavior above. Docstring: T-10-03; the room schedules its single sweep alarm with it so a silent socket is dropped about staleMs after its last sign of life, instead of up to two sweep periods later. It is exported automatically through the existing export of ./presence in packages/core/src/index.ts.
3. TableRoom.ts: make refreshPresence return nextSweepAt(infos, now) (number or null); webSocketClose and webSocketError keep ignoring the result. In the WebSocket accept path, keep "set the alarm only when none is set" but use the value returned by refreshPresence (skip when null) instead of now + PRESENCE_STALE_MS; an existing alarm is never later than the new socket's stale moment, so keeping it is correct. In alarm(), reschedule with the value returned by refreshPresence(now, undefined, false) when it is not null, replacing the check on getWebSockets().length. Update the comments that describe the sweep (the T-10-03 line in the accept path and the alarm() docstring): one alarm, timed to the moment the oldest fresh socket would turn stale, and none when no open fresh socket remains (so an empty table has no alarm). Remove the PRESENCE_STALE_MS import from TableRoom.ts if it becomes unused (lint would flag it).
4. Grep apps, packages and scripts (excluding node_modules, dist, .wrangler and src-tauri/target) for remaining presence comments that cite 60 s or a minute and fix any you find; leave the unrelated 60 s mentions listed in the objective alone.

Full gate from the repo root, all must exit 0: npm run check:pins, npm run typecheck, npm run lint, npx vitest run. The server project runs in workerd: if it hangs or is refused, suspect Kaspersky blocking workerd.exe first and report it; never skip or weaken a test to get past it. Confirm with git diff that no package.json or package-lock.json changed.

Commit (local only): fix(quick-261217-hfx): presence tolerates a throttled hidden tab (150 s) with a sweep timed to the oldest socket.
  </action>
  <verify>
    <automated>cd S:/Documentos/Code/RPGProject && npx vitest run --project core packages/core/test/presence.test.ts && npx vitest run --project server apps/server/test/presence.test.ts && grep -q "PRESENCE_STALE_MS = 150000" packages/core/src/limits.ts && grep -q "export function nextSweepAt" packages/core/src/presence.ts && grep -q "nextSweepAt(" apps/server/src/rooms/TableRoom.ts && npm run check:pins && npm run typecheck && npm run lint && npx vitest run && git diff --quiet HEAD -- package.json package-lock.json packages/core/package.json apps/server/package.json apps/desktop/package.json</automated>
  </verify>
  <done>PRESENCE_STALE_MS is 150000 with a comment explaining the hidden-tab throttling and the accepted cost; nextSweepAt is pure and tested; TableRoom schedules the sweep from it in both places and stops when no fresh socket is open; server test proves the exact reschedule time; the full gate (check:pins, typecheck, lint, vitest run) passes; no dependency files changed; one local commit.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| client socket → TableRoom | pings and closes from untrusted clients drive presence and the sweep alarm |
| room → every seat's socket | presence list broadcast to all seats of the table |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-hfx-01 | Denial of service | TableRoom alarm() / nextSweepAt | low | mitigate | nextSweepAt only considers open sockets that are fresh at now, so every alarm is at least 1 ms ahead and only fires when some socket could turn stale; no alarm when none is open and fresh (Task 3 tests: null cases and exact reschedule). Fewer wake-ups than the fixed 60 s cadence on a healthy table |
| T-hfx-02 | Spoofing | presence list (ACCS-07) | low | accept | A socket that vanished silently (laptop asleep) shows online for up to about 2.5 min; accepted by the author on 2026-12-17. Normal closes still drop presence at once through webSocketClose |
| T-hfx-03 | Information disclosure | MessageTime sr-only text and Tooltip | low | accept | Shows only the createdAt the player already receives in the message payload; plain text via React, never HTML (D-10 guard unchanged) |
</threat_model>

<verification>
- Task verifies pass in order; Task 3 runs the full gate: npm run check:pins, npm run typecheck, npm run lint, npx vitest run (repo root), all exit 0.
- git log shows three local commits with the fix(quick-261217-hfx) prefix; nothing pushed, no deploy, no tauri build.
- No dependency added or changed; .env and .dev.vars untouched.
</verification>

<success_criteria>
- One tip on the message time (hover only, no Tab stop); screen readers get the full date from sr-only text, which resolves IN-53's keyboard point; keyboard users read the date from the day divider (IN-53 closed).
- "Novas mensagens" glides (instant under reduced motion) through a pure, tested scrollBehaviorFor, with no flicker of the button or of the "at the end" state during the glide.
- PRESENCE_STALE_MS = 150000 and the sweep alarm timed by nextSweepAt keep the worst case near the 2.5 min the author accepted.
- Full gate green.
</success_criteria>

<output>
Create `.planning/quick/261217-hfx-ajustes-do-teste-manual-dica-dupla-no-ho/261217-hfx-SUMMARY.md` when done. Record: the alarm finding (sweep cadence depended on the limit; worst case would have doubled to 5 min) and the fix the author chose on 2026-12-17 (option a, nextSweepAt); the author's decision of no Tab stop on the message time, with IN-53's keyboard point resolved by the sr-only full date; the FeedList pitfall (follow effect re-running when the button hides) and how the guard works, flagged as a candidate for a note in the author's vault Codigo/ folder.
</output>
