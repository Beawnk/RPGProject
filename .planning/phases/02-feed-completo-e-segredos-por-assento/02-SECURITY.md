---
phase: 02
slug: feed-completo-e-segredos-por-assento
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: 2026-12-27
---

# Phase 02 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

Audited at `f5ddc7e`. The server and `@rpg/core` have not changed since `3d0cf64` (2026-12-23), which is in the published build.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| TableRoom → each seat (socket and HTTP) | Every event is filtered for the seat before it leaves; anything sent is readable in developer tools | story, Conversa, whispers, edits, unread count |
| Client → Worker → TableRoom (commands) | Untrusted text, recipients, chapter numbers, seqs and caller role | messages, recipient ids, edits, chapter commands |
| Client cursors → page reads and catch-up | Untrusted `before`, `after`, `from` and read-cursor values | seq numbers |
| Seated socket → TableRoom | Inbound frames from a member | only "ping" is accepted |
| Anyone with a code → preview and redeem | A recovery code is a credential for one seat | code (secret, single use, 24 h), table and seat names |
| Old device → TableRoom | It lost its right to the seat | refused requests, unused tickets, open sockets |
| GM screen → clipboard | The recovery code leaves the app by the GM's hand | recovery code |
| Browser storage → screen | Stored preferences can be damaged | seen-whisper seq numbers |
| Phase 1 storage → v4 code | Old rows are read by new code after the migration | all rows of a table |
| Author's machine → GitHub and Cloudflare | Publication, only with approval; the smoke creates throwaway data | source, build, test data |

---

## Threat Register

Paths: `TableRoom.ts`, `Directory.ts` and `migrations.ts` are in `apps/server/src/rooms`, routes in `apps/server/src/http/routes`, server tests in `apps/server/test`, core files in `packages/core/src`, client files in `apps/desktop/src`.

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-02-01-01 | Elevation | a player opening a chapter | high | mitigate | `can(seat, "chapter:manage")` inside the transaction (TableRoom.ts:793-795); chapters.test.ts:154 | closed |
| T-02-01-02 | Tampering | migration v4 on a live room | medium | mitigate | each version and its number in one transaction (migrations.ts:20-29); migration.test.ts:105, 134, 171, 186 | closed |
| T-02-01-03 | DoS | made-up table ids creating storage | medium | mitigate | schema check before any write (TableRoom.ts:790, 888); unknown-table.test.ts:26 covers every table route | closed |
| T-02-01-04 | Tampering | chapter title | low | mitigate | `chapterTitleSchema` at the edge and in the room (chapters.ts:23, TableRoom.ts:786); drawn as text; chapters.test.ts:73 | closed |
| T-02-01-05 | Tampering | late chapter list | low | mitigate | revision bumped in the same transaction (TableRoom.ts:822, 901); `isNewerRevision` (sync.ts:165); tableSlice.test.ts:306 | closed |
| T-02-02-01 | Info disclosure | snapshot and fan-out ignoring the audience | high | mitigate | two chokepoints over `visibleTo` (TableRoom.ts:1402-1417, 1427-1453); `broadcast` excludes events by type (:1470); leak.test.ts:182 | closed |
| T-02-02-02 | DoS | snapshot spam | low | mitigate | 50-row windows, index by chapter, `read:` bucket (ratelimit.ts:56, tables.ts:67) | closed |
| T-02-02-03 | Tampering | late answer reverting a list | low | mitigate | revisions bumped with each change (TableRoom.ts:406, 600, 949); tableSlice.test.ts:241, 333 | closed |
| T-02-02-04 | Info disclosure | inactive seat receiving events | low | mitigate | `viewers()` reads active seats only (TableRoom.ts:1390-1395); ws.test.ts:135 | closed |
| T-02-03-01 | Spoofing | invisible or bidi characters | medium | mitigate | `normalizeText` and `normalizeName` (text.ts:20, 42); `bdi` around names (SeatName.tsx:15, MessageHeader.tsx:23, SystemLine.tsx:43, TextParts.tsx:10); text.test.ts | closed |
| T-02-03-02 | Tampering | user text becoming HTML | high | mitigate | text nodes only, lint ban (eslint.config.js:32-35), no raw HTML in the source; ConversationPanel.test.tsx (literal HTML) | closed |
| T-02-03-03 | Info disclosure | Conversa read bypassing the filter | high | mitigate | `conversationPage` through `readVisible` (TableRoom.ts:1169-1174); route in `READ_PATHS`; conversation.test.ts:189 | closed |
| T-02-03-04 | DoS | flooding the Conversa | low | mitigate | 60 per 60 s per device (tables.ts:153), 8,000 characters; messages.test.ts:90, 152 | closed |
| T-02-04-01 | Info disclosure | whisper reaching a third seat | high | mitigate | `visibleTo` (visibility.ts:24-28) on both chokepoints; canary in raw frames and bodies, also after hibernation (leak.test.ts:182, 190, 214) | closed |
| T-02-04-02 | Info disclosure | missing recipients making a secret public | high | mitigate | `to` is required in a strict schema (messages.ts:45, 53); messages.test.ts:307 | closed |
| T-02-04-03 | Tampering | foreign, inactive, repeated or self recipients | medium | mitigate | `validateRecipients` over the room's own active seats (TableRoom.ts:697); messages.test.ts:319 | closed |
| T-02-04-04 | Info disclosure | retry answered with another whisper | medium | mitigate | client signature (useMessageSender.ts:97-98, 119) and server `isSameMessage` (TableRoom.ts:689-694); messages.test.ts:269 | closed |
| T-02-04-05 | Info disclosure | `seq` gaps show that something hidden exists | low | accept | see Accepted Risks Log | closed |
| T-02-04-06 | Repudiation | not knowing that the GM reads whispers | low | mitigate | fixed sentence in the popover (RecipientPicker.tsx:132-136) and at the box (WhisperHint.tsx); RecipientPicker.test.tsx:127 | closed |
| T-02-05-01 | Info disclosure | catch-up returning hidden events | high | mitigate | `catchUp` through `readVisible` (TableRoom.ts:1212-1234); route in `READ_PATHS`; catchup.test.ts:137 | closed |
| T-02-05-02 | DoS | frames keeping the room awake | medium | mitigate | any frame but "ping" closes the socket with 1008 (TableRoom.ts:1024-1030); socket-inbound.test.ts:55 | closed |
| T-02-05-03 | DoS | catch-up spam or endless loop | medium | mitigate | 200 rows per request, `read:` bucket (tables.ts:79), cursor by `scannedThrough`, 3 s between retries; catchup.test.ts:169 | closed |
| T-02-05-04 | DoS | refused device burning tickets | low | mitigate | `isFinalRefusal` ends the connection (api.ts:59-68, socket.ts:102-106, 128); socket.test.ts:504, 564 | closed |
| T-02-05-05 | Tampering | malformed `after` | low | mitigate | `seqQuerySchema` at the edge (sync.ts:321, tables.ts:82), bound parameters; catchup.test.ts:240 | closed |
| T-02-05-06 | Tampering | old sync loop writing over new state | low | mitigate | one sync per opening, stopped on close, error and restart (socket.ts:77-85); socket.test.ts:409, 434, 459; sync.test.ts:353 | closed |
| T-02-06-01 | Elevation | a player closing or reopening a chapter | high | mitigate | `can` inside the transaction (TableRoom.ts:891-893); chapters.test.ts:296 | closed |
| T-02-06-02 | Tampering | reopening an old chapter | medium | mitigate | `canReopen` checked by the room (chapters.ts:97, TableRoom.ts:853); chapters.test.ts:255 | closed |
| T-02-06-03 | Repudiation | chapter changes without a trace | low | mitigate | each change appends an event with seat and time (TableRoom.ts:913-932); chapters.test.ts:212, 238 | closed |
| T-02-06-04 | DoS | open and close spam by the GM | low | accept | see Accepted Risks Log | closed |
| T-02-07-01 | Info disclosure | old chapter page leaking whispers | high | mitigate | `chapterPage` through `readVisible` (TableRoom.ts:1157-1163); four query forms in `READ_PATHS`; chapters.test.ts:490 | closed |
| T-02-07-02 | Elevation | a player renaming or opening sessions | high | mitigate | same permission check in the room (TableRoom.ts:794, 892); chapters.test.ts:154, 604 | closed |
| T-02-07-03 | DoS | page reads in a loop | low | mitigate | `read:` bucket (routes/chapters.ts:39), pages of 50, index by chapter | closed |
| T-02-07-04 | Tampering | overlay layer hijacking clicks | low | accept | see Accepted Risks Log | closed |
| T-02-08-01 | Info disclosure | page or `hasMore` revealing hidden messages | high | mitigate | `hasMore` counts visible rows only (TableRoom.ts:1434-1452); chapters.test.ts:423, 449 | closed |
| T-02-08-02 | DoS | automatic paging loop | medium | mitigate | one request per edge, stops on failure (tableSlice.ts:319-327, useFeedPaging.ts:84-91); FeedList.test.tsx:443, 513 | closed |
| T-02-08-03 | Tampering | malformed cursors | low | mitigate | strict `pageQuerySchema` (sync.ts:332-339), bound parameters (TableRoom.ts:1322-1323); chapters.test.ts:531 | closed |
| T-02-09-01 | Info disclosure | client filter taken for access control | high | mitigate | `isOverheard` only arranges what the GM already has (visibility.ts:35, rows.ts:83, StoryTabs.tsx:42); the server decides by `visibleTo` | closed |
| T-02-09-02 | Info disclosure | seen whispers on the device | low | accept | see Accepted Risks Log | closed |
| T-02-09-03 | Tampering | damaged localStorage | low | mitigate | validated read that falls back to nothing seen (prefs.ts:107-124); prefs.test.ts:50, 64, 72 | closed |
| T-02-10-01 | Info disclosure | edit of a whisper stored as public | high | mitigate | audience, recipients and chapter copied in SQL (TableRoom.ts:761-771); strict schema (edits.ts:14); edits.test.ts:238, 266 and a second canary | closed |
| T-02-10-02 | Tampering | editing someone else's message | high | mitigate | `editRefusal` in the room (edits.ts:33, TableRoom.ts:754-759); edits.test.ts:147 | closed |
| T-02-10-03 | Info disclosure | edit confirming a hidden message | medium | mitigate | visibility checked first, same 404 `not_found` (TableRoom.ts:743-744); edits.test.ts:280 | closed |
| T-02-10-04 | Repudiation | changing history without a trace | medium | mitigate | append-only event; no UPDATE or DELETE of events outside the migration; mark for every reader (EditedMark.tsx); edits.test.ts:90 | closed |
| T-02-10-05 | DoS | edit spam | low | mitigate | message budget (tables.ts:172); edits.test.ts:302 | closed |
| T-02-11-01 | Info disclosure | earlier version reaching a third player | high | mitigate | original and edits through `readVisible` (TableRoom.ts:1184-1204); route in `READ_PATHS` with both canaries | closed |
| T-02-11-02 | Info disclosure | versions confirming a hidden message | medium | mitigate | same status, headers and body for hidden and missing; edits.test.ts:448 | closed |
| T-02-11-03 | DoS | huge version lists | low | mitigate | `MAX_VERSIONS` 100 (limits.ts:33), `read:` bucket (tables.ts:191); edits.test.ts:492 | closed |
| T-02-12-01 | Info disclosure | unread count revealing whispers | high | mitigate | counted over `readVisible` (TableRoom.ts:1289-1296); conversation.test.ts:303 | closed |
| T-02-12-02 | Info disclosure | one person's reading shown to another | medium | mitigate | the cursor is only in its own seat's answers (TableRoom.ts:1242-1282); leak.test.ts:284 checks raw bodies and frames | closed |
| T-02-12-03 | DoS | cursor writes | low | mitigate | grouped by 2 s, a failed one goes again after 30 s (useConversationRead.ts:79-108), `cursor:` bucket (ratelimit.ts:66), one row per seat and channel; conversation.test.ts:331 | closed |
| T-02-12-04 | Tampering | cursor above the head | low | mitigate | refused above `headSeq` (TableRoom.ts:1250); conversation.test.ts:269 | closed |
| T-02-13-01 | Spoofing | guessing a recovery code | high | mitigate | 31^6 codes from Web Crypto with rejection sampling (invite.ts:52, Directory.ts:74), 24 h, single use, one active per seat (TableRoom.ts:452-490), 30 per 60 s per IP (invites.ts:16, 35); recovery.test.ts:338, 383, 398, 543. Residual: T-02-N-02 | closed |
| T-02-13-02 | Spoofing | old device acting as the seat | high | mitigate | tickets deleted in the transaction (TableRoom.ts:586), sockets closed right after it (:616-637), `memberOf` answers `seat_moved` (:1509); recovery.test.ts:144, 560, 615; leak.test.ts:345 | closed |
| T-02-13-03 | Elevation | a GM taking over a player's seat | medium | accept | see Accepted Risks Log | closed |
| T-02-13-04 | Elevation | a player making codes, or a code for the GM seat | high | mitigate | `can(seat, "seat:recover")` and target check in the room (TableRoom.ts:423-430); recovery.test.ts:515 | closed |
| T-02-13-05 | DoS | the GM losing the GM seat | medium | mitigate | refused before any write (TableRoom.ts:549); recovery.test.ts:503 | closed |
| T-02-13-06 | Info disclosure | preview showing too much | low | mitigate | fixed fields (invite.ts:105-112); the old device id stays on the server (invites.ts:60); recovery.test.ts:633 | closed |
| T-02-13-07 | Info disclosure | codes in logs | low | mitigate | the only log line has route pattern, method and error class (app.ts:19-30, 56-59); onerror.test.ts | closed |
| T-02-13-08 | DoS | late retry marking a rejoined device | low | mitigate | the old device is returned only without an active seat (TableRoom.ts:538-541); recovery.test.ts:451 | closed |
| T-02-14-01 | Tampering | failed D3 load replacing a live code | low | mitigate | only "Tentar de novo" (RecoveryDialog.tsx:169); RecoveryDialog.test.tsx (failed load) | closed |
| T-02-14-02 | Spoofing | late preview of another code | medium | mitigate | answers checked against the code in the field (JoinScreen.tsx:161-180); rename only by "Trocar nome" (:256-269); JoinScreen.test.tsx:417, 479, 699 | closed |
| T-02-14-03 | Info disclosure | copied message read by someone else | low | accept | see Accepted Risks Log | closed |
| T-02-15-01 | DoS | old device in a ticket loop | medium | mitigate | three stops: close code (socket.ts:144, 210), ticket 410 (:128), read 410 (services/sync.ts:51); socket.test.ts:618, 630, 644, 685 | closed |
| T-02-15-02 | Info disclosure | old screen keeping whispers and drafts | medium | mitigate | `tableRefused` clears both slices (tableSlice.ts:430-440, composerSlice.ts:202-211), late answers dropped, `no-store` (app.ts:41-44); tableSlice.test.ts:424, 444; composerSlice.test.ts:218; cache.test.ts | closed |
| T-02-15-03 | Info disclosure | `moved` list of other people | low | mitigate | filtered by the authenticated device (Directory.ts:167-171); me.test.ts:59 | closed |
| T-02-15-04 | Repudiation | code used without the person | medium | mitigate | the screen says to talk to the GM (strings.ts:192-194); recovery line for everybody (strings.ts:295); TableScreen.test.tsx:281 | closed |
| T-02-16-01 | Tampering | migration v4 on live test tables | medium | mitigate | automated v3 to v4 test (migration.test.ts); published after the author's approval on 2026-12-23 (02-16-SUMMARY) | closed |
| T-02-16-02 | Info disclosure | leak only in the published build | high | mitigate | the smoke checks raw frames and four reads of a third device (smoke.mjs:334-407, 529); `smoke:prod` exit 0 (02-16-SUMMARY; not run again here) | closed |
| T-02-16-03 | Info disclosure | secrets in the push | high | mitigate | `.env*` and `.dev.vars*` ignored, no secret file in the history, no known secret pattern in the tree; push approved by the author | closed |
| T-02-16-04 | Tampering | smoke data in production | low | accept | see Accepted Risks Log | closed |
| T-02-N-01 | Spoofing | same display name sends a whisper to the wrong person (no plan registered it; review WR-04) | medium | mitigate | repeated names are numbered once for the whole screen (distinctNames.ts:21-41, tableSlice.ts:228-232); RecipientPicker.test.tsx:58, distinctNames.test.ts | closed |
| T-02-N-02 | Spoofing | the per-IP limit on codes counts one full address, so an IPv6 client can rotate addresses | low | mitigate | missing: ratelimit.ts:11 uses the whole `cf-connecting-ip` | open — below high threshold (non-blocking) |
| T-02-N-03 | DoS | recovery code active in the room after the Directory released it, when the answer is lost after the commit | low | mitigate | missing: routes/recovery.ts:50-55 releases on any throw (same pattern in tables.ts:133-138) | open — below high threshold (non-blocking) |
| T-02-N-04 | DoS | GET recovery has no per-device limit, unlike the feed reads | low | mitigate | missing: routes/recovery.ts:19 (also tables.ts:105 and me.ts:11, from Phase 1) | open — below high threshold (non-blocking) |
| T-02-N-05 | Elevation | a device token never expires and cannot be revoked; an old or stolen device keeps its other tables and may join this one again with the group's invite | medium | mitigate | missing: Directory.ts:36-45 has no expiry or revocation, `join` does not look at `seat_moves` (TableRoom.ts:363-408), and the GM cannot remove a player | open — below high threshold (non-blocking) |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

### Every outbound path of an event

| Path | Where | Filter |
|------|-------|--------|
| Live fan-out | TableRoom.ts:1402 | `visibleTo` per socket, active seats only; no frame when nothing is visible |
| Snapshot, chapter pages, Conversa pages | TableRoom.ts:1123, 1157, 1169 → `feedPage` | `readVisible` |
| Newest edit of each row in a page | TableRoom.ts:1341 | `readVisible` |
| Catch-up | TableRoom.ts:1212 | `readVisible` |
| Versions | TableRoom.ts:1184 | `readVisible`, for the original and the edits |
| Answers of post and edit | TableRoom.ts:1456 | `readVisible` |
| Unread count | TableRoom.ts:1289 | `readVisible` |
| Error answers | http/errors.ts:16 | a code of the closed list, never text of a message |
| Seats, chapters, presence | TableRoom.ts:1470 | the type excludes events |

The other reads of `events` never leave the room as content: `headSeq` (:1300, accepted in D-04) and `eventByCommand` (:1524, the caller's own seat).

---

## Accepted Risks Log

The reason of each one was checked again on 2026-12-27 and still holds.

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-01 | T-02-04-05 | D-04: a player may notice gaps in `seq`, `headSeq` or `scannedThrough` in developer tools. The content, author and recipients never leave. | author (plan 02-04) | 2026-12-21 |
| AR-02 | T-02-06-04 | The GM owns the table; 60 writes per 60 s per device (routes/chapters.ts:72-77). | author (plan 02-06) | 2026-12-21 |
| AR-03 | T-02-07-04 | The layer belongs to the app, has no content and closes on the first click (ChapterRail.tsx:99-109; ChapterRail.test.tsx). | author (plan 02-07) | 2026-12-21 |
| AR-04 | T-02-09-02 | Only table ids, session numbers and seq numbers are stored, never text (prefs.ts:83-86; prefs.test.ts:31). | author (plan 02-09) | 2026-12-21 |
| AR-05 | T-02-13-03 | D-20: limited to the GM's own table, refused on the GM's own device, and announced to everybody. It gives no new secret, because the GM already reads every whisper (D-01). | author (plan 02-13) | 2026-12-21 |
| AR-06 | T-02-14-03 | The code works once, for 24 h, for one seat; the GM can cancel it and the move is announced. | author (plan 02-14) | 2026-12-21 |
| AR-07 | T-02-16-04 | One throwaway table and four devices per run, visible only to themselves (smoke.mjs:5-7). | author (plan 02-16) | 2026-12-21 |

*Accepted risks do not resurface in future audit runs.*

### Informational (non-blocking, from the audit)

- **T-02-13-02, extra check:** no test covers an old client that never completes the close. A throwaway probe on the test runtime used a half-open socket: after the move it received no whisper, before or after the room hibernated. Worth keeping as a permanent test in leak.test.ts.
- **T-02-N-02, size of the risk:** there are 887,503,681 codes. The Workers Free quota is 100,000 requests a day, so even an unlimited attacker has about a 0.011% chance a day against one active code. Counting IPv6 by its /64 would close it.
- **T-02-N-05:** Phase 3.1 (accounts) is the natural place. Removing a player is already a pending todo (`2026-12-27-mestre-remove-jogador-e-renomeia-a-mesa.md`). Until then the GM can cancel the group's invite after a recovery.
- **T-02-N-01 depends on an open decision:** the numbering "Ana (1)" may change (`2026-12-27-nomes-iguais-e-nome-dentro-da-mesa.md`). Whatever replaces it must still tell people apart in the recipient list. Look-alike letters of another alphabet are not detected.
- **GM without recovery:** a GM who loses the device has no way back until Phase 3.1. Author's decision (D-32).
- **T-02-03-01:** WhisperBlocked.tsx:14 joins names into one sentence without `bdi`. Override characters are already removed on the server, so only the word order can look odd.
- **T-02-02-02:** `readVisible` has no ceiling on the rows it scans for a seat that sees very few of them (TableRoom.ts:1434). Only the `read:` bucket bounds it.
- **T-02-13-07:** codes and socket tickets travel in URLs. The app never logs them and wrangler.jsonc turns no log on, but the log settings of the Cloudflare account were not checked.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-27 | 75 (70 planned, 5 added) | 71 | 4 (all below high) | gsd-security-auditor (ASVS L1, block_on high) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-27
