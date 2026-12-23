---
phase: 02-feed-completo-e-segredos-por-assento
plan: 04
subsystem: feed
tags: [whisper, secrets, visibility, leak-test, recipients, popover, react, redux-toolkit, durable-objects, zod]

requires:
  - phase: 02-02
    provides: "visibleTo, fanOutEvents and readVisible (the two outbound filters), events.audience and events.recipients columns"
  - phase: 02-03
    provides: "Conversa channel, useMessageSender with a content signature, drafts per table and channel, bdi rule for names"
provides:
  - "Core: validateRecipients(seats, authorSeatId, to) and recipientsSchema; `to` is a required field of postMessage in both channels ([] = whole table)"
  - "TableRoom.postMessage stores whispers (audience 'whisper', recipients JSON) in the story and in the Conversa"
  - "Server test helpers: SeatRecorder, READ_PATHS, checkReadPath(s), postWhisper, Client.rawFrames"
  - "leak.test.ts: per-seat canary matrix over raw frames and raw HTTP bodies, also after hibernation"
  - "Desktop: RecipientPicker ('Para:'), WhisperFrame, WhisperHint, WhisperBlocked, WhisperReply, useRecipients, features/whisper/labels.ts"
  - "Desktop: composer.recipients + recipientsChosen, COMPOSER_IDS, formatNameList, nameListParts, tokens --whisper-border and the new --feed-action"
affects: [02-05, 02-06, 02-08, 02-09, 02-11, 02-12, 02-15]

actuals:
  tokens: 34101
  tasks: 2
  commits: 3

tech-stack:
  added: []
  patterns:
    - "Every HTTP read that answers with events has one entry in READ_PATHS, and the leak matrix runs over all of them"
    - "Absence is proven by order: a public marker is posted after the secret and awaited on each socket, never a timeout"
    - "An expected status is checked before the body, so an error answer never counts as 'no leak'"
    - "The destination is derived on render from the stored choice and the seat list; no effect rewrites the choice"
    - "Sentences with names are parts (string | { name }) drawn by TextParts, each name in a bdi"

key-files:
  created:
    - apps/server/test/leak.test.ts
    - apps/desktop/src/components/ui/{popover,checkbox}.tsx
    - apps/desktop/src/features/whisper/{labels,useRecipients}.ts
    - apps/desktop/src/features/whisper/{RecipientPicker,WhisperFrame,WhisperHint,WhisperBlocked,WhisperReply,TextParts}.tsx
  modified:
    - packages/core/src/{visibility,messages}.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/test/{helpers,messages.test,conversation.test,ws.test,tables.test}.ts
    - scripts/smoke.mjs
    - apps/desktop/src/index.css
    - apps/desktop/src/lib/format.ts
    - apps/desktop/src/store/composerSlice.ts
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/features/composer/{Composer.tsx,useMessageSender.ts,ids.ts}
    - apps/desktop/src/features/conversation/{ConversationComposer,ConversationItem}.tsx
    - apps/desktop/src/features/feed/MessageItem.tsx
    - apps/desktop/src/strings.ts

key-decisions:
  - "`to` is required and [] means the whole table: a client that forgets the field gets 400 instead of publishing a secret"
  - "The event stores only whom the author chose; the GM is never added to the recipients, visibleTo lets the GM read"
  - "When everybody chosen left, the destination is 'blocked', a state of its own that can never be read as the whole table"
  - "The recipients enter the send signature sorted, so another order of the same people is the same message"
  - "'Responder em sussurro' is hidden in the story while no session is open, since there is no composer there"

patterns-established:
  - "New read path: add it to READ_PATHS in apps/server/test/helpers.ts with name, read, covers and expectedStatus"

requirements-completed: []

coverage:
  - id: D1
    description: "A whisper reaches only its author, its recipients and the GM, live and by HTTP, in the story and in the Conversa, also after the room hibernates"
    requirement: "ACCS-06"
    verification:
      - kind: integration
        ref: "apps/server/test/leak.test.ts#whisper leak matrix (ACCS-06, Phase 2 D-26)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The leak matrix fails on an unexpected status, on an empty answer and on a reader that does not find the whisper"
    requirement: "ACCS-06"
    verification:
      - kind: integration
        ref: "apps/server/test/leak.test.ts#the matrix itself cannot pass by failing"
        status: pass
    human_judgment: false
  - id: D3
    description: "The room refuses a post without `to`, 7 ids, a repeated id, the author, a seat of another table and an inactive seat, and stores nothing"
    requirement: "FEED-04"
    verification:
      - kind: unit
        ref: "packages/core/test/visibility.test.ts"
        status: pass
      - kind: integration
        ref: "apps/server/test/messages.test.ts#recipients (FEED-04, D-01, D-02, D-25)"
        status: pass
    human_judgment: false
  - id: D4
    description: "'Para:' in both composers, and whispers drawn with the dashed outline, the lock and who it is from and to"
    requirement: "FEED-04"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/whisper/RecipientPicker.test.tsx"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/whisper/WhisperFrame.test.tsx"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check: three local seats; the GM whispers to one player and the third sees nothing, live or after a reload"
  - id: D5
    description: "The destination never becomes 'Todos' by itself: who left blocks the send or is taken out, and a retry to other people is a new message"
    requirement: "FEED-04"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/composer/Composer.test.tsx#the destination never changes by itself (FEED-04, T-02-04-04)"
        status: pass
      - kind: automated_ui
        ref: "apps/desktop/src/features/conversation/ConversationComposer.test.tsx#ConversationComposer whispering (FEED-04, D-07)"
        status: pass
    human_judgment: false
  - id: D6
    description: "'Responder em sussurro' answers the author and the others in the same channel with one click"
    requirement: "FEED-04"
    verification:
      - kind: automated_ui
        ref: "apps/desktop/src/features/whisper/WhisperFrame.test.tsx#Responder em sussurro (UI-SPEC)"
        status: pass
    human_judgment: true
    rationale: "Plan's human-check: in a 320px column with six long names the sentence wraps inside the outline and the button goes to the line below (seen in headless Edge, author's eye still pending)"

duration: 16min
completed: 2026-12-22
status: complete
---

# Phase 2 Plan 04: Sussurros e teste de vazamento Summary

**Anyone at the table can whisper to chosen people in the story or in the Conversa; the room checks the recipients against its own seats, only the author, the recipients and the GM ever receive the event, and a canary test reads every raw frame and body per seat to prove it.**

## Performance

- **Duration:** 16 min (to the last task commit)
- **Completed:** 2026-12-22
- **Tasks:** 2
- **Files:** 42 changed
- **Tests:** 710 passing in 67 files (610 in 63 before the plan)

## Accomplishments

- `postMessage` takes a required `to`. The room validates it over its active seats and stores the author's intent, never the GM as an extra recipient.
- `leak.test.ts` runs 4 whisper shapes in 2 channels (8 scenarios), 2 more with hibernation, and one over the other answers and a reopened socket.
- "Para:" works the same in both composers, stays after a send, and always tells a player that the GM reads whispers.
- A whisper never turns public by itself, and answering one takes one click.

## Task Commits

1. **Task 1 (tracer): whisper end to end and the leak test** - `fce346e` (feat)
2. **Task 2 RED: recipients who left and the whispered reply** - `5a5aa0f` (test)
3. **Task 2 GREEN** - `4e00303` (feat)

## What the leak test covers

Seats: GM, author, recipients, a third player, and the GM of another table with a socket open on that table.

| Outbound path | How it is checked |
|---|---|
| WebSocket `events` push | Raw frames of every seat; one copy for each reader, none for the others |
| Other WebSocket frames (presence, seats, chapters) | Same raw frames, everything received during the scenario, including a session opened after the whisper |
| Socket opened after the whisper | Raw frames of a second socket of the excluded player: nothing is replayed |
| `GET /api/tables/:id/snapshot` (story and Conversa windows) | `READ_PATHS`, for every seat; 404 for the outsider |
| `POST /messages` answer | The author gets the event; an excluded seat replaying the whisper's `clientCmdId` gets its own new event |
| `GET /me/tables`, `POST /ws-ticket`, `GET` and `POST /invite`, `POST /chapters`, invite preview | Raw bodies read by the third player and by the outsider |

Hibernation: the object is evicted before the whisper and again before the reads, with the sockets open. A property set on the old instance is gone afterwards, which proves the eviction.

**Not covered:** Worker logs, and routes that do not exist yet (history pages, sync, edits, versions). `seq` gaps stay visible in developer tools (D-04, accepted).

### Mutation check

Each change was made in `TableRoom.ts`, run against `leak.test.ts`, and reverted (file compared byte by byte with the original).

| Mutation | Result |
|---|---|
| `fanOutEvents` sends every event to every seat | Fails: "frames of Caio with the whisper: expected 1 to be 0" |
| `readVisible` returns every row | Fails: "GET /snapshot read by Caio leaks the whisper" |
| `readVisible` returns no row | Fails: the author's POST answers 500 instead of 201 |
| Page reads drop every whisper, for readers too | Fails: "GET /snapshot read by Bea holds the whisper" (positive control) |

The scenario "Ana to Bia and Caio" keeps passing under the first two, as it should: everybody at that table is a reader.

### Adding a path to READ_PATHS

In `apps/server/test/helpers.ts`, add one entry:

- `name`: shown in the failure message.
- `read(token, tableId, scenario)`: the request. The scenario has `chapterNumber` and `seq` for paths that need them.
- `covers(scenario)`: whether a reader must find the whisper in this answer.
- `expectedStatus(seat, scenario)`: the exact status. `memberStatus` gives 200 to members and 404 to an outsider.

The answer must also hold the public marker, which is posted after the whisper in both channels. No change to `leak.test.ts` is needed.

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `scripts/smoke.mjs`, `tables.test.ts` and `ConnectionBanner.test.tsx` were not in the plan's list**
- **Found during:** Task 1
- **Issue:** `to` is now required, so the smoke posts were refused; the Composer now has a Tooltip, so a test that renders it needs `TooltipProvider`.
- **Fix:** `to: []` in the smoke posts, provider in the test. In `tables.test.ts` only a comment changed.
- **Commit:** fce346e

**2. [Rule 2 - Missing functionality] The sentence for more than one person who left**
- **Found during:** Task 2
- **Issue:** The UI-SPEC has only the singular "{nome} não está mais na mesa."
- **Fix:** "{nomes} não estão mais na mesa." for two or more; the rest of the sentence is the same.
- **Commit:** 4e00303

**3. [Rule 2 - Missing functionality] "Responder em sussurro" hidden in the story with no open session**
- **Found during:** Task 2
- **Issue:** There is no story composer then, so the button would do nothing visible.
- **Fix:** `WhisperReply` checks `openChapterOf`. The Conversa is not affected.
- **Commit:** 4e00303

`FeedItem.tsx` is in the plan's list and did not need a change. `ids.ts` was added to it (`COMPOSER_IDS`).

## TDD Gate Compliance

Task 2: RED `5a5aa0f` (12 failing tests), GREEN `4e00303`. Some tests of the RED commit already passed, because Task 1 had built the base they check: the recipients in the send signature, the destination derived on render and kept after a send, and no trace of other people's whispers. They stay as regression tests.

## Tracer gate

After `fce346e` the full `<verify>` of Task 1 ran again and passed (core, server, desktop, typecheck, lint, build, smoke). As in 02-01 to 02-03, the `<human-check>` goes to the end-of-phase UAT (`human_verify_mode: end-of-phase`).

## Visual check

Headless Edge, local Worker, 7 people with 32-character names, at 1440px and 400px. The whisper sentence wraps inside the outline in the 688px story column, in the 320px Conversa column and on the narrow window; the button goes to the line below when it does not fit; the popover shows all six people; nothing overflows sideways.

## Known Limits

- `to` is required on the wire, so an app version built before this plan cannot post to a server deployed after it. Deploy the server and hand out the new app together.
- When the hint line appears above the box, the composer grows and the list above it loses that height, so the last message can end up partly hidden until the person scrolls.
- If a recipient who left comes back while the choice is untouched, the whisper includes them again; the button shows it.

## Known Stubs

None.

## Issues Encountered

None that changed the plan.

## User Setup Required

None.

## Next Phase Readiness

- FEED-04 stays Pending until 02-09 (the GM's tabs) and ACCS-06 until 02-15.
- Plans that add a read path (history, sync, versions) add their entry to `READ_PATHS`.
- Nothing was pushed or deployed, and no dependency was added.

## Self-Check: PASSED

- Created files exist: leak.test.ts, popover.tsx, checkbox.tsx and the features/whisper files.
- Commits fce346e, 5a5aa0f and 4e00303 are on master.
- `npm run typecheck`, `npm run lint`, `npx vitest run` (710) and `npm run smoke:local` passed after the last commit.
