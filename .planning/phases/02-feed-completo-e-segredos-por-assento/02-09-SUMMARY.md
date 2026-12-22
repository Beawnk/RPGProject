---
phase: 02-feed-completo-e-segredos-por-assento
plan: 09
subsystem: feed
tags: [whisper, tabs, radix, redux-toolkit, localstorage, client-view]

requires:
  - phase: 02-04
    provides: "whisper audience, visibleTo, WhisperFrame, 'Responder em sussurro', leak matrix"
  - phase: 02-08
    provides: "useFeedPaging with the automatic fill, PageEdge, useFeedScroll, test/listLayout.ts"
provides:
  - "Core: isOverheard (a whisper between players, as the GM receives it)"
  - "Desktop: StoryTabs ('História' | 'Sussurros', GM only), WhisperLine, useJumpToMessage, useSeenWhispers"
  - "rows.ts: option view (all, story, whispers), row kind whisperGroup, countUnseenWhispers"
  - "prefs.ts: getSeenWhispers, markWhispersSeen, addSeen; localStorage key rpg.seenWhispers@{host}"
  - "composer.storyTabByTable and storyTabChosen; lib/tabTrigger.ts shared by both tab bars"
affects: [02-10, 02-12, 02-14, 02-16]

actuals:
  tokens: 15113
  tasks: 2
  commits: 3

tech-stack:
  added: []
  patterns:
    - "A view of the feed is an option of buildFeedRows over the same window, so scroll, paging and day dividers are shared"
    - "A group row has two keys: React follows its first message (focus survives), the reading position and the follow-scroll follow its newest"
    - "A hook that moves the list on mount sits between useFeedScroll and useFeedPaging, so the anchor is read after the move"
    - "A check that depends on the position reads the list itself in an effect, not the atBottom state of the render before the move"

key-files:
  created:
    - apps/desktop/src/features/feed/StoryTabs.tsx
    - apps/desktop/src/features/feed/WhisperLine.tsx
    - apps/desktop/src/features/feed/useJumpToMessage.ts
    - apps/desktop/src/features/feed/useSeenWhispers.ts
    - apps/desktop/src/features/feed/StoryTabs.test.tsx
    - apps/desktop/src/services/prefs.test.ts
    - apps/desktop/src/lib/tabTrigger.ts
  modified:
    - packages/core/src/visibility.ts
    - packages/core/test/visibility.test.ts
    - apps/desktop/src/features/feed/{rows.ts,rows.test.ts,FeedList.tsx}
    - apps/desktop/src/features/table/TableColumn.tsx
    - apps/desktop/src/routes/TableScreen.tsx
    - apps/desktop/src/services/prefs.ts
    - apps/desktop/src/store/composerSlice.ts
    - apps/desktop/src/strings.ts

key-decisions:
  - "The GM's tabs are a view over what the server already sends; visibleTo, the server and the wire did not change"
  - "A compact line names its people in alphabetical order, so a page of older whispers never swaps the names"
  - "Seen whispers are a mark (read to the end) plus the seqs reached by 'Ver'; held in memory too, so a blocked storage changes nothing on screen"
  - "'Ver' marks as seen only the whisper it reaches, not the whole line"

patterns-established:
  - "Tabs of the table screen use TAB_TRIGGER (lib/tabTrigger.ts)"

requirements-completed: [FEED-04]

coverage:
  - id: D1
    description: "'História' shows whispers between players as one line with the count and without their text; whispers with the GM stay in place; players have no tab bar"
    requirement: "FEED-04"
    verification:
      - kind: unit
        ref: "apps/desktop/src/features/feed/rows.test.ts#buildFeedRows for the GM's tabs"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/feed/StoryTabs.test.tsx#StoryTabs, the GM's 'História'"
        status: pass
    human_judgment: false
  - id: D2
    description: "'Sussurros' lists every whisper of the session; 'Ver' switches, scrolls to the first of the line, focuses it and highlights it for 2 s"
    requirement: "FEED-04"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/feed/StoryTabs.test.tsx#StoryTabs, 'Sussurros' and 'Ver'"
        status: pass
      - kind: manual_procedural
        ref: "Headless Edge with the local Worker: jump, highlight, and 0px of movement when the older page entered"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check: a GM and two players whisper to each other. Nobody judged how the jump and the highlight feel, and WebView2 was not run"
  - id: D3
    description: "The empty text shows only when nothing before nor after could hold a whisper; until then the tab loads page by page"
    requirement: "FEED-04"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/feed/StoryTabs.test.tsx#StoryTabs, 'Sussurros' with nothing to show"
        status: pass
    human_judgment: false
  - id: D4
    description: "Neutral counter of unseen whispers between players: 1 to 9 and 9+, kept per table and session on the device, nothing sent to the server"
    requirement: "FEED-04"
    verification:
      - kind: unit
        ref: "apps/desktop/src/services/prefs.test.ts#seen whispers on this device"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/feed/StoryTabs.test.tsx#StoryTabs, the counter of unseen whispers"
        status: pass
    human_judgment: false
  - id: D5
    description: "Players get no sign of whether the GM read their whisper"
    requirement: "FEED-04"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/feed/StoryTabs.test.tsx#the whole flow (no fetch, no page request)"
        status: pass
    human_judgment: true
    rationale: "The plan marks this prohibition as verification by judgment: the record is only in localStorage and no request is made"
  - id: D6
    description: "Six 32-character names wrap centered inside the column, with 'Ver' on the next line"
    verification:
      - kind: manual_procedural
        ref: "Headless Edge at 1280px (column 720px) and 400px: no horizontal overflow, 'Ver' below and centered"
        status: pass
    human_judgment: true
    rationale: "Visual backstop truth of the plan; measured and seen in screenshots by the executor only"

duration: 13min
completed: 2026-12-22
status: complete
---

# Phase 2 Plan 09: Abas "História | Sussurros" do mestre Summary

**The GM now reads the story and the private talk apart: whispers between players are one line without text in "História", all of them are in "Sussurros", "Ver" jumps from one to the other, and a neutral counter says how many are still unseen on this device.**

## Performance

- **Duration:** about 13 min
- **Started:** 2026-12-22T23:07Z
- **Completed:** 2026-12-22T23:20Z
- **Tasks:** 2
- **Files:** 17 changed (1177 insertions, 25 deletions)
- **Tests:** 1134 passing in 76 files (1081 before the plan)

## Accomplishments

- `isOverheard` in the core says which whispers the GM only receives for being the GM. It arranges the screen and decides nothing about who receives what.
- Both tabs are the same `FeedList` with another view, so scroll, paging, day dividers and "Novas mensagens" work in both.
- "Ver" reaches the first whisper of its line and stays there while the older page enters above.
- The record of what was seen holds only table ids, session numbers and seq numbers. It is validated on read and never throws.

## Task Commits

1. **Task 1 (tracer): the two tabs, the compact line and "Ver"** - `086d545` (feat)
2. **Task 2 RED: the counter** - `dfcc6f9` (test)
3. **Task 2 GREEN: the counter** - `0cce053` (feat)

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

No auto-fixes: no bug or missing piece outside the plan came up. Differences from the plan's text:

- `features/feed/useJumpToMessage.ts` is a new file: the jump of "Ver" has its own hook instead of growing `FeedList`.
- `lib/tabTrigger.ts` is a new file and `TableColumn.tsx` was touched: the plan asks for the same trigger style as the table column, so the class string moved out to be shared. Its value did not change.
- `countUnseenWhispers` is a pure function in `rows.ts`, tested in `rows.test.ts`.
- `FeedList.test.tsx` did not change. The test with whispers only on an older page is in `StoryTabs.test.tsx`, where the tabs are.

## TDD Gate Compliance

- Task 2: RED `dfcc6f9` (26 tests failing), GREEN `0cce053`.
- Three of the new tests passed already in RED ("no pill", "opening the tab sees everything", "blocked storage"): with no counter yet, there was nothing to show. They stay as guards.

## Browser check

Headless Edge with the local Worker: a session with a window of 50 and an older page, a table with six long names and a quiet table. 27 checks, 25 passed. The other two were the check's own fault:

- "No write request while reading" saw one POST, to Kaspersky's web protection (`me.kis.v2.scr.kaspersky-labs.com`), which injects into the page. No request to the app besides reads.
- "First trigger aligned to the column" was 7.5px off, which is half the scrollbar of the feed. The tab bar is centered over the whole column, like the composer below already is. Left as it is.

The script is temporary and was not committed.

## Tracer gate

The `<verify>` of Task 1 passed in full right before its commit (core 22 tests, desktop 122). There was no stop: `human_verify_mode` is `end-of-phase`, as in 02-01 to 02-08.

## Not verified (pending for the author)

- **Task 1 (human-check):** local, with a GM and two players: the players whisper to each other; the GM's "História" shows only the line with "Ver", and "Ver" opens the whisper in the other tab.
- **Look of the highlight:** `--accent` is the same gray as the speech balloon and the avatar, so during the 2 s the balloon of a highlighted speech blends into the background.
- WebView2 (the installed app) was not run, only Edge. Nobody listened with a screen reader.

## Known Limits

- **Older whispers can be taken as seen without having been loaded.** Reading "Sussurros" to its end marks everything up to the newest whisper, including older ones still on pages that were not loaded (more than 50 messages arrived while the GM was away, and the whispers on screen already fill it). The plan asks for this mark, but its flagged assumption says older ones "count once the GM scrolls to them": they only do while they are above the mark. Storing where the loaded window began would close it, if the author wants.
- "Ver" marks only the whisper it reaches. The others of the same line stay counted until the end of the list is seen.
- If a bigger window brings the end into sight without any scrolling, the whispers are marked at the next scroll or message.

## Requirement status

FEED-04 stays Pending in REQUIREMENTS.md while 02-16, which also declares it, has no summary.

## Known Stubs

None.

## User Setup Required

None.

## Next Phase Readiness

- Ready for 02-10. The pill of the tab ("1" to "9", "9+") has its text in `strings.whisper.unseenPill`; the Conversa counter can use the same rule.
- 02-12 (edits): if an event that draws nothing enters the story window, it splits a compact line, because only the previous row is compared.
- No server change and no new dependency. Nothing was pushed or deployed.

## Self-Check: PASSED

- The seven created files exist.
- Commits 086d545, dfcc6f9 and 0cce053 are on master.
- `npm run typecheck`, `npm run lint`, `npm run build`: exit 0. `npx vitest run`: 76 files, 1134 tests passed.
