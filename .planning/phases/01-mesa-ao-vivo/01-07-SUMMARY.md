---
phase: 01-mesa-ao-vivo
plan: 07
subsystem: feed-ui
tags: [react, tailwind, feed, scroll, empty-state, a11y, pt-br]
status: complete

requires:
  - "01-02: tokens (--feed-*, --font-narration mapped in @theme), lib/format.ts (formatTime, formatFullDateTime, dayLabel), shadcn Avatar/Tooltip/Separator"
  - "01-05: InviteDialog (D1)"
  - "01-06: FeedItem/MessageItem minimal stub, SystemLine, tableSlice events/seats/mySeatId, Composer"
provides:
  - "lib/initials.ts: initials(name)"
  - "features/feed/rows.ts: FeedRow, buildFeedRows(events, seats, now), hasStoryMessages(events)"
  - "features/feed/scroll.ts: isNearBottom(scrollTop, clientHeight, scrollHeight, threshold = 80)"
  - "MessageItem full UI-SPEC anatomy (narration card, action row with rule, speech balloon with CSS quotes)"
  - "MessageTime, DayDivider, NewMessagesButton, EmptyFeed (GM/player), FeedList (role=log scroll column)"
  - "FeedItem now takes { event, authorName } (name resolved by buildFeedRows)"
affects: [01-08, 01-09, 01-10, 01-11]

actuals:
  tokens: 13000     # chars/4 over the realized diff (~41.6k chars) + this SUMMARY
  tasks: 2
  commits: 4        # ff570f6, 54d8eac, 7323e40 + final docs commit

tech-stack:
  added: []
  patterns:
    - "Scroll-follow decided during render (React 'adjust state when a prop changes' pattern): the last seq is tracked in state, the decision uses the near-bottom flag saved by onScroll, and a layout effect only touches the DOM (no setState in effects)"
    - "Day labels use a 'now' kept in state and refreshed by a timer at the next local midnight (client only), so a session crossing midnight keeps Hoje/Ontem right"
    - "jsdom scroll tests: scrollHeight/clientHeight/scrollTop patched on HTMLElement.prototype (scrollTop clamped per element via WeakMap), removed in afterEach"
    - "Tooltip with its own TooltipProvider inside MessageTime, so a message renders alone (no app-level provider needed)"

key-files:
  created:
    - apps/desktop/src/lib/initials.ts
    - apps/desktop/src/lib/initials.test.ts
    - apps/desktop/src/features/feed/MessageTime.tsx
    - apps/desktop/src/features/feed/MessageItem.test.tsx
    - apps/desktop/src/features/feed/rows.ts
    - apps/desktop/src/features/feed/rows.test.ts
    - apps/desktop/src/features/feed/scroll.ts
    - apps/desktop/src/features/feed/FeedList.tsx
    - apps/desktop/src/features/feed/FeedList.test.tsx
    - apps/desktop/src/features/feed/DayDivider.tsx
    - apps/desktop/src/features/feed/NewMessagesButton.tsx
    - apps/desktop/src/features/feed/EmptyFeed.tsx
  modified:
    - apps/desktop/src/features/feed/MessageItem.tsx
    - apps/desktop/src/features/feed/FeedItem.tsx
    - apps/desktop/src/features/feed/FeedItem.test.tsx
    - apps/desktop/src/routes/TableScreen.tsx
    - apps/desktop/src/strings.ts

key-decisions:
  - "Long text uses Tailwind 4's `wrap-anywhere` utility (overflow-wrap: anywhere) instead of `break-words` + an arbitrary property: both set overflow-wrap, so together the winner would depend on CSS order"
  - "role=log sits on the scroll container itself (FeedList), with the 720px column inside; the empty state renders inside the same column below the system lines"
  - "EmptyFeed owns its own InviteDialog instance (the header keeps its own): Radix mounts the dialog body only while open, so two instances cost nothing and EmptyFeed stays self-contained"
  - "FeedList is keyed by tableId in TableScreen, so switching tables resets the scroll state"

requirements-completed: [FEED-01, FEED-02, FEED-07]

duration: 9min
completed: 2026-12-17
---

# Phase 1 Plan 07: Um feed que dá gosto de ler Summary

**The feed now follows the UI-SPEC anatomy end to end: a wide narration card, action rows with avatar and an action-colored rule, speech balloons with CSS curly quotes, pt-BR times with the full date on hover, day dividers, scroll-follow with a "Novas mensagens" button, and GM/player empty states.**

## Performance

- **Duration:** about 9 min
- **Started:** 2026-12-17T02:04Z
- **Completed:** 2026-12-17T02:12Z
- **Tasks:** 2 (tracer + TDD)
- **Files:** 17 (12 created, 5 modified)

## Accomplishments

- `MessageItem` renders the three types told apart by layout, icon and written label (never color alone); type colors paint only the 16px icon, the 14px label and the action's 2px rule. Bodies are React text nodes with `whitespace-pre-wrap wrap-anywhere`; names wrap (`min-w-0 wrap-anywhere`) inside a `flex-wrap` header so the time is never pushed out.
- `MessageTime`: `<time dateTime=ISO>` with "HH:MM", the full "15 de dezembro de 2026, 14:32" in `title` and a shadcn Tooltip.
- `buildFeedRows` inserts day rows by the device's local day ("Hoje", "Ontem", "12 de dezembro", year when not current) and resolves author names from the current seats ("Alguém" when the seat is gone).
- `FeedList`: own scroll column (`role="log"`, `aria-live="polite"`, "Mensagens da mesa"), opens at the end, follows within 80px or for the reader's own message, otherwise keeps the position and shows the accent "Novas mensagens" button (ArrowDown, 150ms `motion-safe` fade) above the composer.
- Empty states: GM "A mesa está pronta" + outline "Convidar jogadores" opening D1; player "A história ainda não começou" below the "{nome} entrou na mesa." line.

## Task Commits

1. **Task 1 (tracer): feed anatomy and pt-BR time**: `ff570f6` (feat)
2. **Task 2 RED: failing tests for rows, scroll and empty states**: `54d8eac` (test)
3. **Task 2 GREEN: day dividers, scroll-follow and empty states**: `7323e40` (feat)

## Verification

- `npx vitest run --project desktop MessageItem initials`: 12 passed (tracer verify re-run before Task 2)
- `npx vitest run --project desktop rows FeedList FeedItem MessageItem`: 33 passed
- Acceptance greps: `text-feed-narration` 1, `border-feed-action` 1, `text-feed-speech` 1, `whitespace-pre-wrap` 1 (MessageItem); `export function buildFeedRows` 1; `role="log"` 1 in FeedList (0 left in TableScreen)
- `npm run build -w apps/desktop` builds; the generated CSS has `wrap-anywhere`, `font-narration`, `border-feed-action`, the `before:`/`after:` curly-quote rules and `motion-safe:duration-150`
- Full gate: `npm run check:pins` ok, `npm run typecheck` clean, `npm run lint` clean, `npx vitest run` **230 tests in 29 files** green (was 199 in 25)

## Manual checks pending

- Task 1 `<human-check>` (tracer gate, not blocking per orchestrator rules): local table with one narration, one action and one speech → the three are distinguishable without color (layout, icon, label); hovering the time shows the full pt-BR date. Note: the time carries both `title` and the Radix tooltip (as the plan asks), so on a long hover the native title may show next to the tooltip; if that looks doubled, drop `title` and keep the tooltip.
- Task 2 `<human-check>`: with about 40 messages, scroll up and send from the other window → position stays and "Novas mensagens" appears; clicking goes to the end. New table: GM sees "A mesa está pronta", player sees "A história ainda não começou".
- Backstop truths: an 8.000-character narration and a 300-character URL without spaces stay inside the 720px column; a 32-character name without spaces wraps in the header. Covered by classes and tests in jsdom (no layout there), so confirm visually once.

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Day labels would go stale across midnight**
- **Found during:** Task 2
- **Issue:** `buildFeedRows` needs `now`; calling `Date.now()` during render is impure (react-hooks lint) and a value fixed at mount keeps "Hoje" on yesterday's messages when a session crosses midnight with the table open (common for evening RPG sessions).
- **Fix:** `useNow()` in FeedList keeps `now` in state and refreshes it with a timer at the next local midnight (client code, not a Durable Object).
- **Files modified:** apps/desktop/src/features/feed/FeedList.tsx
- **Commit:** 7323e40

**2. [Rule 3 - Blocking] FeedItem test updated for the new prop**
- **Found during:** Task 2
- **Issue:** FeedItem now receives `authorName` (resolved once by `buildFeedRows`, with the "Alguém" fallback) instead of the seat list; `FeedItem.test.tsx` (not in `files_modified`) used the old `seats` prop.
- **Fix:** the test passes `authorName`; same four cases.
- **Commit:** 7323e40

**3. [Plan wording] `break-words` replaced by `wrap-anywhere`**
- The plan asks for `break-words` plus an arbitrary `overflow-wrap: anywhere`. Both set `overflow-wrap`; Tailwind 4.3 ships `wrap-anywhere`, which alone gives the intended behavior (and also lets flex items shrink below a long word). `whitespace-pre-wrap` stays.

`index.css` needed no change: `--font-narration` was already mapped in `@theme` by plan 01-02 (`font-narration` utility).

## TDD Gate Compliance

- RED `54d8eac` → GREEN `7323e40`: sequence present. In RED both new suites failed at import (`rows`, `scroll` and `FeedList` did not exist).

## Known Stubs

| File | Line | Reason |
|------|------|--------|
| apps/desktop/src/store/connectionSlice.ts | `failed` status | Carried from 01-06: declared, not dispatched yet; plan 01-10 owns it |

The 01-06 `MessageItem` stub is resolved by this plan.

## Threat Flags

None. T-07-01 (stored XSS) stays mitigated: bodies are React text nodes, no Markdown or linkify, lint bans raw HTML props, and the tests check that a URL renders without an `<a>`. T-07-02 mitigated by `wrap-anywhere`. T-07-03 accepted (no virtualization, Phase 2).

## Issues Encountered

None.

## Next Phase Readiness

- 01-08/01-09 (participants bar) can reuse `initials()` and the same Avatar fallback classes (`bg-secondary text-sm font-semibold`).
- 01-10 (connection banner) sits outside FeedList; the feed's scroll state is local to FeedList and keyed by table.

## Self-Check: PASSED
