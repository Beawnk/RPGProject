---
phase: 02-feed-completo-e-segredos-por-assento
reviewed: 2026-12-22T23:56:26Z
depth: standard
scope: plans 02-01 to 02-09 only (02-10 to 02-16 not executed yet)
diff_base: 732a2d809379626e93ea4fb12888b10708a37197
files_in_scope: 144
files_reviewed: 97
files_reviewed_list:
  - .gitignore
  - apps/desktop/src/components/ui/alert-dialog.tsx
  - apps/desktop/src/components/ui/checkbox.tsx
  - apps/desktop/src/components/ui/dropdown-menu.tsx
  - apps/desktop/src/components/ui/popover.tsx
  - apps/desktop/src/components/ui/tabs.tsx
  - apps/desktop/src/features/chapters/AskNextSession.tsx
  - apps/desktop/src/features/chapters/ChapterList.tsx
  - apps/desktop/src/features/chapters/ChapterRail.tsx
  - apps/desktop/src/features/chapters/ChapterTitleDialog.tsx
  - apps/desktop/src/features/chapters/CloseChapterDialog.tsx
  - apps/desktop/src/features/chapters/OpenChapterDialog.tsx
  - apps/desktop/src/features/chapters/ReopenButton.tsx
  - apps/desktop/src/features/chapters/StoryNotice.tsx
  - apps/desktop/src/features/chapters/labels.ts
  - apps/desktop/src/features/chapters/useHoverOpen.ts
  - apps/desktop/src/features/composer/Composer.tsx
  - apps/desktop/src/features/composer/MessageCounter.tsx
  - apps/desktop/src/features/composer/SendError.tsx
  - apps/desktop/src/features/composer/ids.ts
  - apps/desktop/src/features/composer/useMessageSender.ts
  - apps/desktop/src/features/conversation/ConversationComposer.tsx
  - apps/desktop/src/features/conversation/ConversationItem.tsx
  - apps/desktop/src/features/conversation/ConversationName.tsx
  - apps/desktop/src/features/conversation/ConversationPanel.tsx
  - apps/desktop/src/features/feed/EmptyFeed.tsx
  - apps/desktop/src/features/feed/FeedItem.tsx
  - apps/desktop/src/features/feed/FeedList.tsx
  - apps/desktop/src/features/feed/MessageHeader.tsx
  - apps/desktop/src/features/feed/MessageItem.tsx
  - apps/desktop/src/features/feed/PageEdge.tsx
  - apps/desktop/src/features/feed/StoryTabs.tsx
  - apps/desktop/src/features/feed/SystemLine.tsx
  - apps/desktop/src/features/feed/WhisperLine.tsx
  - apps/desktop/src/features/feed/rows.ts
  - apps/desktop/src/features/feed/scroll.ts
  - apps/desktop/src/features/feed/useFeedPaging.ts
  - apps/desktop/src/features/feed/useFeedScroll.ts
  - apps/desktop/src/features/feed/useJumpToMessage.ts
  - apps/desktop/src/features/feed/useNow.ts
  - apps/desktop/src/features/feed/useSeenWhispers.ts
  - apps/desktop/src/features/participants/ParticipantRow.tsx
  - apps/desktop/src/features/participants/ParticipantsPanel.tsx
  - apps/desktop/src/features/table/TableColumn.tsx
  - apps/desktop/src/features/table/TableMenu.tsx
  - apps/desktop/src/features/whisper/RecipientPicker.tsx
  - apps/desktop/src/features/whisper/TextParts.tsx
  - apps/desktop/src/features/whisper/WhisperBlocked.tsx
  - apps/desktop/src/features/whisper/WhisperFrame.tsx
  - apps/desktop/src/features/whisper/WhisperHint.tsx
  - apps/desktop/src/features/whisper/WhisperReply.tsx
  - apps/desktop/src/features/whisper/labels.ts
  - apps/desktop/src/features/whisper/useRecipients.ts
  - apps/desktop/src/index.css
  - apps/desktop/src/lib/format.ts
  - apps/desktop/src/lib/tabTrigger.ts
  - apps/desktop/src/lib/useMediaQuery.ts
  - apps/desktop/src/routes/TableScreen.tsx
  - apps/desktop/src/services/api.ts
  - apps/desktop/src/services/prefs.ts
  - apps/desktop/src/services/socket.ts
  - apps/desktop/src/services/sync.ts
  - apps/desktop/src/store/composerSlice.ts
  - apps/desktop/src/store/tableSlice.ts
  - apps/desktop/src/strings.ts
  - apps/server/src/http/app.ts
  - apps/server/src/http/ratelimit.ts
  - apps/server/src/http/routes/chapters.ts
  - apps/server/src/http/routes/tables.ts
  - apps/server/src/index.ts
  - apps/server/src/rooms/TableRoom.ts
  - apps/server/src/rooms/migrations.ts
  - packages/core/src/chapters.ts
  - packages/core/src/errors.ts
  - packages/core/src/events.ts
  - packages/core/src/index.ts
  - packages/core/src/limits.ts
  - packages/core/src/messages.ts
  - packages/core/src/protocol.ts
  - packages/core/src/revision.ts
  - packages/core/src/seats.ts
  - packages/core/src/sync.ts
  - packages/core/src/text.ts
  - packages/core/src/visibility.ts
  - scripts/skeleton-check.mjs
  - scripts/smoke.mjs
  - apps/desktop/src/features/whisper/WhisperFrame.test.tsx
  - apps/desktop/src/store/tableSlice.test.ts
  - apps/desktop/src/test/fixtures.ts
  - apps/server/test/catchup.test.ts
  - apps/server/test/helpers.ts
  - apps/server/test/leak.test.ts
  - apps/server/test/messages.test.ts
  - apps/server/test/migration.test.ts
  - apps/server/test/presence.test.ts
  - apps/server/test/socket-inbound.test.ts
  - apps/server/test/ws.test.ts
findings:
  critical: 0
  warning: 4
  info: 3
  total: 7
status: issues_found
---

# Phase 2: Code Review Report (plans 02-01 to 02-09)

**Reviewed:** 2026-12-22T23:56:26Z
**Depth:** standard
**Files Reviewed:** 97 of 144 in scope (all 86 source files in full; 11 of 58 test files, see "Coverage")
**Status:** issues_found

This report covers **plans 01 to 09 only**. Message editing, the read cursor and new-OOC notice, seat recovery and the extended smoke belong to plans 02-10 to 02-16, so their absence is not reported.

## Narrative Findings (AI reviewer)

## Summary

**No leak was found on the server.**

- Every event that leaves the room goes through `fanOutEvents` or `readVisible`, and both apply `visibleTo`.
- `hasMore` flags and page cursors count visible rows only.
- Whispers do not move the seat or chapter revisions.
- Error answers and logs carry no message data.
- `headSeq` and `scannedThrough` do show that hidden events exist, which D-04 accepts.
- Chapter commands are authorized inside their transaction. Recipients are checked against the active seats of the room.

**The defects are in the client.** The main one is in the feed state: a second snapshot that arrives after the person changed session can drop a live message for good (WR-01). The others are a false "could not open the table" screen (WR-02), a reply button that changes the recipients of a composer that is not on screen (WR-03), and a recipient list where two people with the same name cannot be told apart (WR-04).

**Checks run:** `npx vitest run` passed (76 files, 1134 tests). `npm run typecheck` and `eslint .` were clean. WR-01, WR-02, WR-03 and the normalization cases of IN-01 were reproduced with throwaway tests outside the repository, against the real reducers, thunks and components.

## Warnings

### WR-01: A second snapshot can drop a live message for good after the person changes session

**Classification:** WARNING
**File:** `packages/core/src/sync.ts:279-314` (`applySnapshot`), `packages/core/src/sync.ts:257-267` (`isSettled`), `packages/core/src/sync.ts:148-161` (`requestChapter`); triggered by `apps/desktop/src/services/sync.ts:75-80` and `apps/desktop/src/store/tableSlice.ts:148-159`

**Issue:** Opening a table can apply two reads of it: the snapshot of `openTable`, and the snapshot or catch-up of `startSync`. `applySnapshot` accepts any snapshot whose `headSeq` is not below `syncedThrough`. While the sync is not live, the cursor does not move with live frames, so a snapshot that is older than what already arrived on the socket still passes `isLateSnapshot`. It normally survives this by re-adding the events held in the windows. `requestChapter` breaks that, because it throws the story window away and drops events of other known chapters, counting on its own page read.

Case A, reproduced with the real reducer:

1. Session 1 is closed and Session 2 is open. The first snapshot (`headSeq` 10) is applied, and the second one, also read at 10, is still on its way.
2. The person opens Session 1. Live message 11 of Session 2 arrives and is dropped, since that session will be loaded when opened.
3. The person clicks "Ir para a Sessão 2". `story` is null and the page is requested.
4. The second snapshot arrives and fills the window with messages up to 10. `takeFeed` sees the window filled and clears `storyRequest`.
5. The requested page, which contains message 11, is discarded. Result: `seqs: [10]`, nothing pending.

Case B, also reproduced: `isSettled` compares `closedAt` with `?? null`, so a session that was **reopened** (null on both sides) counts as "closed since the same moment". The person opened it at its beginning while it was closed, its page is still loading, and live message 12 waits in `pending`. The snapshot (`headSeq` 12) keeps the empty window and drops everything up to 12. The page, read before the message, then fills the window without it.

The next live frame moves the cursor past the gap, so a later catch-up never asks for the message. It only comes back when the session or the table is loaded again. This breaks D-27 ("sem duplicar nem pular eventos"). The window is narrow, which is why this is not critical: it needs a slow second read (up to the 15 s timeout), a change of session and a message at that moment. The server keeps the message.

A randomized simulation with the real store, `startSync` and thunks over a model server found 19 failing runs in 60,000, all of this family. No existing test covers a snapshot that arrives after `showChapter` with a live event in between.

**Fix:** Apply a snapshot only when there is no cursor. With a cursor, the catch-up already brings everything, in order. With these two changes the same 60,000 runs gave 0 failures:

```ts
// packages/core/src/sync.ts, applySnapshot (replaces the isLateSnapshot test; isSettled goes away)
if (state.syncedThrough !== null) return applyChapters(state, snapshot.chapters);

// apps/desktop/src/services/sync.ts, run(), before dispatch(snapshotLoaded(snapshot))
// openTable's snapshot got there first: catch up from its cursor instead.
if (getState().table.feed.syncedThrough !== null) continue;
```

Some current tests describe the old rule ("on a later snapshot…", "a second snapshot…") and need to change with it. `snapshotLoaded` should use the same condition for `table` and `mySeatId`. Add cases A and B as tests.

### WR-02: Returning to a table can show "Não foi possível abrir a mesa" over a table that is loaded and live

**Classification:** WARNING
**File:** `apps/desktop/src/store/tableSlice.ts:310-315`, `apps/desktop/src/store/tableSlice.ts:353-372`

**Issue:** This is WR-55 of the Phase 1 review coming back through the new catch-up path. `openTable.rejected` keeps the table only when `status === "ready"`. On a return visit to the same table the slice keeps its cursor, so the socket's sync reads `catchUp`, not a snapshot, and `catchUpApplied` never sets `status`. Only `snapshotLoaded` does.

1. The person opens table A, goes to "Minhas mesas" and comes back. `openTable.pending` sets `status: "loading"` and the cursor stays.
2. The socket opens and the catch-up finishes. The feed is up to date and live.
3. The snapshot request of `openTable` fails (15 s timeout, a 5xx, or 429, since both share the `read:` budget).
4. `status` becomes `"error"`, and the feed, composer and Conversa give way to the error screen.

The opposite order has the same end: a rejection followed by a successful catch-up does not clear the error. On a first opening the sync's snapshot heals it, but here nothing does until the person clicks "Tentar de novo". Reproduced with the real reducer: `status: "error"`, `loadError: "network"`, with the Conversa loaded.

**Fix:**

```ts
catchUpApplied: (state, action) => {
	const { tableId, page } = action.payload;
	if (!isCurrent(state, tableId)) return;
	takeSeats(state, page.seats);
	takeFeed(state, applyCatchUp(state.feed, page));
	// The table answered: a failed duplicate read no longer matters (WR-55).
	if (state.feed.syncedThrough !== null) {
		state.status = "ready";
		state.loadError = null;
	}
},
```

Test both orders: catch-up then rejection, and rejection then catch-up.

### WR-03: "Responder em sussurro" in an old session silently changes who the open session's composer writes to

**Classification:** WARNING
**File:** `apps/desktop/src/features/whisper/WhisperReply.tsx:20-30`

**Issue:** The button is hidden in the story only when **no** session is open (`openChapterOf(feed.chapters) !== null`). While somebody rereads a closed session and another one is open, the footer shows `StoryNotice` ("Você está lendo a Sessão 1…") instead of the composer, but the button is still there. A click then:

- finds no box to focus, so nothing visible happens;
- dispatches `recipientsChosen` for the story, which belongs to the open session.

Concrete case: the GM rereads the whispers of Session 1 with Session 2 open and clicks the button. Nothing seems to happen, so they go back to Session 2 and write a narration. It goes out as a whisper to those people, and the rest of the table never gets it. The dashed box and the hint line do show the destination, but the GM did not choose it knowingly. The failure is towards too private, not towards a leak.

Reproduced by rendering the component with Session 1 on screen and Session 2 open: the story recipients became `["ana"]` and the focus stayed on `body`. The existing test covers only "no session open".

**Fix:** Offer it only where the composer is on screen:

```ts
const open = openChapterOf(feed.chapters);
const canWrite = channel === "conversation" || (open !== null && open.number === feed.viewedChapter);
```

### WR-04: Two people with the same name cannot be told apart when choosing who receives a whisper

**Classification:** WARNING
**File:** `apps/desktop/src/features/whisper/RecipientPicker.tsx:119-131`, `apps/desktop/src/features/whisper/labels.ts:71-73`; the server side is `apps/server/src/rooms/TableRoom.ts:316-348` (`join`) and `apps/server/src/rooms/TableRoom.ts:591-605` (`renameSeat`)

**Issue:** Nothing stops two seats of a table from having the same display name: `join` and `renameSeat` do not compare names, and a name can change at any time. A row of the picker shows only the name, plus the "Mestre" badge for the GM. With two players called "Ana" the GM sees two identical rows. If the wrong one is ticked, a secret goes to the wrong player, and nothing on screen reveals it: the button, the hint and the sent message all say "Ana".

A player can also take another player's name in the middle of a game. In Phase 1 a repeated name was only confusing; now it decides who reads a secret. I found no decision about repeated names in the phase documents. This was confirmed by reading the code, not by a test.

**Fix:** The choice is the author's:

1. Tell repeated names apart in the client, in the picker and in the whisper sentence, for example "Ana (1)" and "Ana (2)" by order of joining. This needs no server change and refuses nobody. **Recommended.**
2. Refuse in `join` and `renameSeat` a name already taken by an active seat. It is stricter, but it adds an error in the beginner's way, and a rename covers several tables at once, so it would need a rule for partial refusals.

Either way, compare names after removing what IN-01 lists, or a look-alike gets around the rule.

## Info

### IN-01: Names that look the same can still differ, and a message can be invisible

**Classification:** WARNING (minor, Info tier)
**File:** `packages/core/src/text.ts:6-8`, `packages/core/src/text.ts:14-16`, `packages/core/src/text.ts:31-39`

**Issue:** `normalizeName` promises that "two names that look the same are the same". It keeps U+200D on purpose, for joined emoji, but anywhere in the name, and it does not remove variation selectors, which are not `\p{Cf}`. `"Ana\u200D"` and `"Ana\uFE0F"` are both accepted and stay different from `"Ana"`. For messages, `normalizeText` keeps U+200B, so a message made only of it passes `messageTextSchema` and appears as an empty message.

**Fix:** In names, keep U+200D and U+FE0F only next to a pictographic character, and remove them elsewhere. In `messageTextSchema`, refuse a text that matches `INVISIBLE_ONLY`.

### IN-02: In a session reread from its beginning and then reopened, new messages do not show, not even the reader's own

**Classification:** WARNING (minor, Info tier). Already recorded in `02-08-SUMMARY.md` as following the plan and left for the UAT. It is listed here because no pending plan covers it.
**File:** `packages/core/src/sync.ts:74-79`, `packages/core/src/sync.ts:103-107`; visible through `apps/desktop/src/features/composer/useMessageSender.ts:122-130`

**Issue:** The GM opens the last closed session from the list (more than 50 rows, so it starts at the beginning) and clicks "Reabrir Sessão n". The composer appears. What they send goes to `pending`, because the window has more after it: the box empties, the list does not change, and there is no "Novas mensagens". It looks as if the message was lost, and invites sending it again.

**Fix:** When a list change reopens the session on screen and its window does not reach the end, ask for that session again. `requestChapter` already opens an open session at its end. Alternatively, do it on the person's first send.

### IN-03: The server answers a repeated `clientCmdId` with the stored message even when the text or the recipients differ

**Classification:** WARNING (minor, Info tier)
**File:** `apps/server/src/rooms/TableRoom.ts:391-396`

**Issue:** `postMessage` compares only the event type. A second request with the same id, another text or another `to` gets 201 with the **old** event, and the new content is dropped without an error. The app never does this, because `useMessageSender` creates a new id when the signature changes. That rule, "a retry never answers with a message that went to other people" (T-02-04-04), therefore lives only in the client, although the server is meant to serve other callers later (the AI GM of v2). There is no leak: the answer goes only to the seat that wrote the stored message.

**Fix:** Also compare `existing.body === text` and the audience (`toAudience(existing)` against the validated one), and answer `invalid_input` when they differ. Compare the body with the stored original, so an edit from 02-10 does not break a legitimate retry.

## Coverage

- **Source and config files:** all 86 read in full.
- **Test files read in full (5):** `fixtures.ts`, `catchup.test.ts`, `leak.test.ts`, `migration.test.ts`, `socket-inbound.test.ts`.
- **Test files read in part (6):** `WhisperFrame.test.tsx`, `tableSlice.test.ts`, `helpers.ts`, `messages.test.ts`, `presence.test.ts`, `ws.test.ts`.
- **Test files not opened (47):** all the others. They ran in the full suite and were searched for `.only`, `.skip`, sleeps and empty assertions, with nothing to report. For the `sync.test.ts` files in core and desktop and for `socket.test.ts`, the test names were also read, to see what is covered.
- **Test reliability:** the leak matrix is sound. It checks the status before the body, has a positive control, and proves absence by message order instead of by waiting. It searches for the text of the whisper, so a leak of its metadata alone (author, recipients, seq) would not fail it. The rate-limit tests that fail at the turn of a minute are already in `deferred-items.md`.
- **Not verified:** real devices, WebView2, screen readers and the production server.

---

_Reviewed: 2026-12-22T23:56:26Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
