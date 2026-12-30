---
gsd_state_version: 1.0
current_phase: 02.1
current_phase_name: Mensagens em blocos e respostas
status: executing
stopped_at: Phase 2.1 UI-SPEC approved
last_updated: "2026-12-30T10:41:23.425Z"
last_activity: 2026-12-30
last_activity_desc: Phase 02.1 execution started
state_head: 11933b2ce38ed665ae12db2d1ffa0c77925ed520
progress:
  total_phases: 12
  completed_phases: 3
  total_plans: 51
  completed_plans: 51
  percent: 25
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-12-17)

**Core value:** Um grupo de amigos, a maioria iniciante em RPG, consegue jogar uma campanha inteira no app (ao vivo e no assíncrono) com narração, dados que ninguém forja e fichas do sistema, sem precisar entender notação de dados nem regras de cor.
**Current focus:** Phase 02.1 — Mensagens em blocos e respostas

## Current Position

Phase: 02.1 (Mensagens em blocos e respostas) — EXECUTING
Plan: 12 of 12
Status: 12 of 12 plans done, gaps to close
Last activity: 2026-12-30 — Phase 02.1 execution started

Progress: [███░░░░░░░] 27% (3 of 10 phases)

## Performance Metrics

**Velocity:**

- Total plans completed: 39
- Average duration: -
- Total execution time: 0.0 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01 | 11 | - | - |
| 2 | 16 | - | - |
| 02.2 | 12 | - | - |

**Recent Trend:**

- Last 5 plans: -
- Trend: -

*Updated after each plan completion*
**Per-Plan Metrics:**

| Plan | Duration | Tasks | Files |
|------|----------|-------|-------|
| Phase 01 P01 | 8min | 2 tasks | 45 files |
| Phase 01 P02 | 42min | 2 tasks | 52 files |
| Phase 01 P03 | 25min | 3 tasks | 72 files |
| Phase 01 P04 | 13min | 2 tasks | 29 files |
| Phase 01 P05 | 9min | 2 tasks | 14 files |
| Phase 01 P06 | 11min | 2 tasks | 26 files |
| Phase 01 P07 | 9min | 2 tasks | 17 files |
| Phase 01 P08 | 11min | 2 tasks | 30 files |
| Phase 01 P09 | 9min | 2 tasks | 12 files |
| Phase 01 P10 | 13min | 2 tasks | 29 files |
| Phase 01 P11 | 10min + author UAT | 2 tasks | 4 files |
| Phase 02 P01 | 19min | 2 tasks | 55 files |
| Phase 02 P02 | 14min | 2 tasks | 48 files |
| Phase 02 P03 | 12min | 2 tasks | 48 files |
| Phase 02 P04 | 16min | 2 tasks | 42 files |
| Phase 02 P05 | 15min | 2 tasks | 26 files |
| Phase 02 P06 | 15min | 2 tasks | 33 files |
| Phase 02 P07 | 34min | 3 tasks | 38 files |
| Phase 02 P08 | 45min | 2 tasks | 23 files |
| Phase 02 P09 | 13min | 2 tasks | 17 files |
| Phase 02 P10 | 24min | 2 tasks | 45 files |
| Phase 02 P11 | 16min | 2 tasks | 26 files |
| Phase 02 P12 | 20min | 2 tasks | 36 files |
| Phase 02 P13 | 24min | 2 tasks | 41 files |
| Phase 02 P14 | 7min | 2 tasks | 10 files |
| Phase 02 P15 | 23min | 2 tasks | 33 files |
| Phase 02.2 P01 | 10min + author check | 2 tasks | 14 files |
| Phase 02.2 P02 | 23min | 2 tasks | 15 files |
| Phase 02.2 P03 | 8min | 2 tasks | 13 files |
| Phase 02.2 P04 | 8min | 2 tasks | 11 files |
| Phase 02.2 P05 | 6min | 2 tasks | 12 files |
| Phase 02.2 P06 | 14min | 2 tasks | 17 files |
| Phase 02.2 P07 | 11min | 2 tasks | 8 files |
| Phase 02.2 P08 | 12min | 2 tasks | 10 files |
| Phase 02.2 P09 | 54min + author decision | 2 tasks | 14 files |
| Phase 02.2 P10 | 7min | 2 tasks | 2 files |
| Phase 02.2 P11 | 10min | 3 tasks | 7 files |
| Phase 02.1 P01 | 17min | 2 tasks | 63 files |
| Phase 02.1 P02 | 6min | 2 tasks | 15 files |
| Phase 02.1 P03 | 29min | 3 tasks | 25 files |
| Phase 02.1 P04 | 14min | 2 tasks | 22 files |
| Phase 02.1 P05 | 11min | 2 tasks | 14 files |
| Phase 02.1 P06 | 26min | 3 tasks | 49 files |
| Phase 02.1 P07 | 25min | 3 tasks | 36 files |
| Phase 02.1 P08 | 30min | 3 tasks | 26 files |
| Phase 02.1 P09 | 22min | 3 tasks | 23 files |
| Phase 02.1 P10 | 28min | 3 tasks | 45 files |
| Phase 02.1 P11 | 26min | 3 tasks | 11 files |

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- [Init]: Backend = Cloudflare Workers + Durable Objects (SQLite, one object per campaign); server in JS, business rules in the pure `packages/core` shared with the client and tested with Vitest.
- [Phase 1 discuss]: Client = Tauri 2 + React SPA (TypeScript, Redux Toolkit, Tailwind) — replaced Vue 3 + Pinia on 2026-12-15 with a platform adapter (tauri | browser) from Phase 1; the same SPA is the web fallback (PLAT-03).
- [Roadmap]: Foundations land in the first slice that needs them: event log + device identity (Phase 1), `visibleTo` + leak test (Phase 2), server dice (Phase 3), template schema + evaluator (Phase 4).
- [Roadmap]: Friends install only from Phase 3 on, so their first build already carries the updater; before that they test through the web version.
- [Roadmap]: ACCS-01 mapped to Phase 4 (choosing the sheet template needs the built-in templates); Phases 1-3 create tables with a name only.
- [Phase 01]: 01-01: Server URL is https://rpgmesa.bsineleck.workers.dev; deps at approved cooldown pins (Hono 5.0.0), see 01-DEPENDENCIES.md
- [Phase 01]: 01-01: root overrides vite to 8.4.2 (vitest pulled 8.4.4, inside the cooldown window)
- [Phase 01]: 01-01: core schema modules import z from ./zod (jitless set before any schema is built); new /api routes are private by default via the gate in apps/server/src/index.ts
- [Phase 01]: 01-02: shadcn components pulled with 'shadcn view' and rewritten (registry declares unapproved npm package 'cn')
- [Quick 261216-q9y]: author approved cn@0.5.2 (2026-12-16); ui components import cn from "cn", lib/utils.ts and tailwind-merge removed, so future `shadcn add` output needs no import rewrite (supersedes the 'cn' part of the 01-02 decision above)
- [Phase 01]: 01-02: messageForError(error) is the single path from a thrown value to pt-BR text (reads code from ApiError and RTK serialized errors)
- [Phase 01]: 01-02: a failed create keeps its clientCmdId and reuses it on retry
- [Phase 01]: 01-03: Worker live at https://rpgmesa.bsineleck.workers.dev, repo public (Beawnk/RPGProject); CORS allows only http://tauri.localhost; deploy stays manual (no secrets in CI)
- [Phase 01]: 01-03: PLAT-06 kept Pending (constraint on all visible text, later plans add screens); ACCS-04 and PLAT-03 marked complete
- [Phase 01]: 01-04: PUBLIC_LIMITER ratelimits binding used as planned (miniflare honors it); Free-plan availability to confirm at next deploy (A3), fallback Directory rate_hits
- [Phase 01]: 01-04: invite status decided in TableRoom (core inviteStatus); Directory keeps every code ever issued so replaced codes answer revoked and are never reused
- [Phase 01]: 01-05: revoke is idempotent (200 { revoked: false } with nothing active); an expired invite stays 'expired', not 'revoked'
- [Phase 01]: 01-05: clipboard failure never throws to the UI; copyText returns false and D1 selects the text (message fallback = read-only Textarea) with the Ctrl+C hint
- [Phase 01]: 01-06: A8 holds — real WebSockets open in @cloudflare/vitest-plugin tests (exports.default.fetch + Upgrade + response.webSocket.accept()); no fallback needed for 01-08/01-10
- [Phase 01]: 01-06: GET /api/tables/:id/ws is public in the /api gate; the single-use 60 s ticket (ws_tickets, consumed in one transaction) is the auth
- [Phase 01]: 01-06: composer drops the pending clientCmdId when text or mode changes (edited text = new command); retry reuses it
- [Phase 01]: 01-07: feed scroll-follow decided during render from the near-bottom flag saved on scroll; layout effect only scrolls (no setState in effects)
- [Phase 01]: 01-07: long text uses Tailwind wrap-anywhere (not break-words + arbitrary property); EmptyFeed owns its own InviteDialog instance
- [Phase 01]: 01-08: StartGate treats an unreachable-server identity like a known device; only anonymous goes straight to S1 (01-09 draws the errors)
- [Phase 01]: 01-08: S4 order is a pure orderMyTables: opened tables by lastOpenedAt desc, then the rest by joinedAt desc
- [Phase 01]: 01-08: PATCH /api/devices/me renames the seat room by room, best effort; the Directory name is the source of truth
- [Phase 01]: 01-08: Trocar nome in S2/S3 saves the rename before create/join only when the normalized name changed
- [Phase 01]: 01-09: a 401 on /entrar or /criar forgets the device without leaving the screen (invite links survive a stale token; the form registers a new device)
- [Phase 01]: 01-09: apiFetch treats every 401 as 'device unknown' except ticket_invalid (the WebSocket ticket's 401), checked from the error body
- [Phase 01]: 01-10: presence is computed from the room's sockets on every accept/close/error and by a DO alarm sweep (stale > 60 s without ping); nothing about presence touches SQL, events or logs
- [Phase 01]: 01-10: the 'failed' banner is derived from lostAt + 30 s (bannerState), not dispatched; 'Tentar agora' restarts the 30 s count and forces ws.reconnect()
- [Phase 01]: 01-10: the composer renders while the table opens (no seat yet: no mode row, disabled box with 'Conectando…'); a drop never disables the box, only 'Enviar'
- [Phase 01]: 01-11: Phase 1 two-computer UAT passed with a beginner friend on the deployed Worker; solo-checklist findings fixed same day (60365de, d10af01, cbe6b5c, 118a3c9)
- [Phase 01]: 01-11: ratelimits bindings (PUBLIC_LIMITER, MESSAGE_LIMITER) accepted on Workers Free (closes 01-04 A3; rate_hits fallback not needed)
- [Phase 01]: 01-11: Kaspersky put the installer and rpgproject.exe in its restricted group on the author's machine; friends' install guide is a follow-up for the Phase 3 install rehearsal
- [Phase 01 close]: presence stale window 150 s (alarm scheduled at the oldest socket's deadline via core nextSweepAt); client reconnects only after 2 missed pongs and shows the banner after a 3 s grace (author keeps partysocket's default backoff and observes)
- [Phase 01 close]: web build security headers pinned by apps/desktop/src/webHeaders.test.ts (UAT item 5); 01-SECURITY.md verified 51/51 threats closed, 7 accepted risks
- [Phase 02]: 02-02: events leave the room only through fanOutEvents (sockets) and readVisible (HTTP), both over core visibleTo; broadcast cannot take events at compile time
- [Phase 02]: 02-02: client feed rules live in core sync.ts (FeedState); syncedThrough moves only with a snapshot, and lists (chapters, seats) are ordered by revision
- [Phase 02]: 02-02: wire version 2 breaks version 1 both ways: server and web deploy together, installed app needs a new build
- [Phase 02]: 02-03: each composer's draft and send state live in the store, per table and channel, so a tab switch or a closed Sheet loses neither the text nor the failure notice
- [Phase 02]: 02-03: the Conversa/Participantes column is mounted only where it shows (aside from 1024px, Sheet below), through useMediaQuery
- [Phase 02]: 02-03: normalizeText drops control and bidi characters; normalizeName also drops invisible ones (except U+200D) and a name with nothing visible is refused (IN-01)
- [Phase 02]: 02-04: `to` is a required field of postMessage ([] = whole table); without it the server answers 400, so a client bug never publishes a secret
- [Phase 02]: 02-04: a whisper stores only whom the author chose; the GM reads it through visibleTo and is never added to the recipients
- [Phase 02]: 02-04: every new HTTP read that answers with events gets an entry in READ_PATHS (apps/server/test/helpers.ts), so the leak matrix covers it
- [Phase 02]: 02-05: the sync cursor moves by scannedThrough (catch-up) or by live frames only once the sync of the current socket opening finished; services/sync.ts owns snapshot, pages, reload and the 3 s retry
- [Phase 02]: 02-05: codes that end the table's connection live in isFinalRefusal (services/sync.ts); 02-15 adds the seat-moved code there
- [Phase 02]: 02-05: a frame other than 'ping' closes the socket with 1008 (IN-03 closed); 'ping' is answered without waking the room (RESEARCH A1 proven)
- [Phase 02]: 02-06: closing and reopening a chapter are no-ops when the state is already the asked one (no clientCmdId, no event, no revision); a new chapter command goes through TableRoom.changeChapter
- [Phase 02]: 02-06: storyNotice (features/chapters/labels.ts) alone picks the story footer's text and buttons; null means the composer shows
- [Phase 02]: 02-06: 'Pedir a próxima sessão' is one Conversa message per click, tied to one closing (number and closedAt), in memory only
- [Phase 02]: 02-06: AlertDialogAction/Cancel pass className to Button (merged, not joined); a test that only looks for the wanted class does not prove the color
- [Phase 02]: 02-07: showChapter (tableSlice) is the only way to put a session on screen or to load its missing messages; only its last request counts, and a failure waits for the person or the next connection
- [Phase 02]: 02-07: FeedState.openedFrom ('start' only for a closed session somebody chose) decides the page asked for and where the feed opens; a second snapshot keeps that session, reopening the table does not
- [Phase 02]: 02-07: the list of sessions opens by hover (useHoverOpen) or by command, drawn in place for the Tab order; a layer over the whole window swallows the first click outside (author observes it in the UAT)
- [Phase 02]: 02-07: a title change writes no event, only the row and chapters.revision; changeChapter takes [] for 'changed without an event' and null for a no-op
- [Phase 02]: 02-08: loadPage (tableSlice) is the only way to grow a window of the feed; a page belongs to the window it was asked for, and takeFeed drops the request when that window's cursor changes, so no gap is hidden
- [Phase 02]: 02-08: useFeedPaging owns the trigger (200px), the reading anchor (data-feed-row, never a day divider) and the retry for both lists; the browser's overflow-anchor is off, and it is called after useFeedScroll
- [Phase 02]: 02-08: while a window does not reach its end (reachesEnd false) a new last row is a page, not news: no follow and no 'Novas mensagens'; live messages, the reader's own too, wait for the last page
- [Phase 02]: 02-08: hasMore is information only on the side a page grows to (visible rows only); on the cursor's side the server always answers true
- [Phase 02]: 02-08: browser checks run Edge with --inprivate --disable-extensions --disable-sync: a fresh profile signs in with the Windows account, and the synced extensions' tabs hide the test page, which then draws no frames
- [Phase 02]: 02-09: the GM's 'História | Sussurros' tabs are a view of buildFeedRows over what the server already sends (core isOverheard); visibleTo, server and wire unchanged
- [Phase 02]: 02-09: seen whispers = a mark set at the end of the list plus the seqs reached by 'Ver', per table and session in localStorage; older never-loaded whispers fall under the mark (known limit, see 02-09-SUMMARY)
- [Phase 02]: 02-10: an edit is a message.edited event whose audience, recipients and chapter are copied from the original row by the INSERT itself; the client sends only text and clientCmdId
- [Phase 02]: 02-10: pages count messages only (NOT_IN_PAGES has message.edited) and withLatestEdits adds the newest edit of each; windows and pending keep one edit per message
- [Phase 02]: 02-10: core editRefusal decides who may edit, in the room and on the screen; EDITABLE_TYPES is a closed list, rolls must never enter it
- [Phase 02]: 02-10: with an edit open in a list, somebody else's message never moves that list; an open edit whose box is not on screen gives way to a new one
- [Phase 02]: 02-10: a new read path keeps both canaries of the leak scenarios (canary and editCanary)
- [Phase 02]: 02-11: a read about something hidden (GET /messages/:seq/versions) answers exactly like one about nothing; a read path without the public marker is whisperOnly in READ_PATHS
- [Phase 02]: 02-11: an edit caught by a closing session stays read-only to be copied, or closes when nothing changed; a 409 chapter_closed counts only for the chapter revision the author held (refusedRevision)
- [Phase 02]: 02-11: recovery is proven by comparing the whole feed of a client that dropped with one that stayed (test/fakeRoom.ts); a new event kind goes into playWhileAway
- [Phase 02]: after 02-11 (author, 2026-12-23): an edit left open when the next session opens over the current one stays as it is (text in memory only, no notice); the notice waits until after v2, see SEED-003
- [Phase 02]: 02-12: a seat's read cursor (POST /read-cursor) goes only in the answers to that seat, never in a frame; the count goes through readVisible and stops at UNREAD_CAP
- [Phase 02]: 02-12: what is marked as read never passes the sync cursor, and a client that read further than the server's count keeps its own (core unread.ts)
- [Phase 02]: 02-12: 'on the screen' is the shown prop of the column (a closing Sheet is still mounted); useConversationUnread is the only source of the pill
- [Phase 02]: 02-13: a recovery code is redeemed only by TableRoom.redeemCode, one transaction with every check before the first write; memberOf is the only place that says seat_moved, so a new method must find its caller through it
- [Phase 02]: 02-13: read cursors stay with their seat (the recovered seat never takes the cursor of the one it replaced), and a seat that becomes inactive has its active recovery code revoked
- [Phase 02]: 02-13: the old device id is for the route and the Directory only, never in an answer, event or frame; a device whose seat moved is SeatRecorder.moved in the leak matrix (exact 410 on every read path)
- [Phase 02]: 02-13: S2 submits only with a preview on screen (codePreviewSchema by kind); a recovery creates a device through ensureDeviceForSeat and never renames one
- [Phase 02]: 02-14: a name change opened on S2's invite form is not applied to a recovery; only the recovery card's own 'Trocar nome' renames the device
- [Phase 02]: 02-14: a code nobody issued turns the S2 button off (invite or recovery alike); D3 shows its explanation only without a code
- [Phase 02]: 02-15: every /api answer carries Cache-Control: no-store (Chromium keeps a 410 for good, so a device that joined again still read seat_moved); a new refusal status is checked in a real browser too
- [Phase 02]: 02-15: a failed request of the open table goes through reportRefusal (tableSlice); after tableRefused nothing of that table is taken until it is opened again. isFinalRefusal now lives in services/api.ts
- [Phase 02]: 02-15: a table reopened at the start whose seat moves while in use is explained in S5; only one that never opened goes to S4 with the notice
- [Phase 02.2]: 02.2-01: scripts/ui-measure.mjs is the proof that nothing moves: diff against 02.2-layout-baseline.json; an accepted change enters its EXCEPTIONS array with the UI-SPEC number
- [Phase 02.2]: 02.2-01: an ornament is mounted only while preferences.ornaments is true, never hidden by CSS, and its negative z-index layer needs an isolated parent or it is painted behind body::before
- [Phase 02.2]: 02.2-01: rpg.ornaments is read by the lazy initialState of preferencesSlice, before the first drawing; no inline script, no CSP change, never sent to the server
- [Phase 02.2]: 02.2-02: the :root names of index.css are the theme contract (palette then shape); contrast.test.ts and sources.test.ts guard them, a theme goes on html
- [Phase 02.2]: 02.2-02: controls never reset their outline (the base :focus-visible rule draws it; -outline-offset-2 where the parent clips); panel-composer goes together with panel
- [Phase 02.2]: 02.2-03: what opens over the screen is border-frame + inset-ring-2 with its role radius and shadow, on bg-popover or bg-sidebar, never bg-background; the sheet frames only its left edge with an inset shadow, so a child with its own background covers it
- [Phase 02.2]: 02.2-03: the header of Minhas mesas is transparent and marked data-app-header; ornaments.css already places that screen's narrow moon (44px, 26px, 74px), plan 02.2-07 builds on it
- [Phase 02.2]: 02.2-04: TAB_TRIGGER (lib/tabTrigger.ts) holds the look of the pill and each tab bar places it; inside a panel or the sheet nothing with its own background reaches the edge, or it covers the frame
- [Phase 02.2]: 02.2-05: byArrival (lib/avatarTone.ts: joinedAt, then id) is the only order of seats, for the list and for the colors; the seventh player takes color 2 again, seats that left still count, and SeatAvatar is the only avatar of a seat
- [Phase 02.2]: 02.2-06: the ⋯ of every screen is AppMenu; items of a screen go in as children behind their own can(mySeat, ...), undefined when there is none, and Enfeites stays last. Header-less screens draw it first in a relative wrapper (absolute top-1 right-4)
- [Phase 02.2]: 02.2-06: a menu per role is tested by its whole list of lines, separators included (test/menu.ts: menuLines, readAppMenu)
- [Phase 02.2]: 02.2-07: in ornaments.css a drawing's colors and movement go by class and its place is scoped to its layer (.outside-sky), so 02.2-08 reuses drawings.tsx; no filter or SVG-child scale on what animates, and a glow that dims uses a still dark copy under it
- [Phase 02.2]: 02.2-08: an ornament of the table is a root 'ornament pointer-events-none absolute -z-10', aria-hidden, mounted only with Enfeites on; the table swaps its set once, at 1192px; star rhythms are shared by every .stars drawing and the feed dots are feed-dots, a sibling of sky-dots
- [Phase 02.2]: 02.2-09 (author, 2026-12-26): every ornament stays, no cut of D-12; in `ui-measure.mjs perf` the longest task that draws a frame at 6x only warns (two runs disagreed, and the app passes 50 ms without ornaments too). "Fluido" is confirmed on the second computer in 02.2-12
- [Phase 02.2]: 02.2-09: the "90% of the frames" part of perf also counts frames the ornaments make by themselves; at 6x the main thread commits about 31 frames per second with ornaments and 44 without, so that part alone does not prove smooth scrolling
- [Phase 02.2]: 02.2-09: nothing in the app may listen to animationiteration (one listener wakes the main thread at each turn of each star); animationTurns.ts keeps React from doing it by replacing addEventListener on the root and body, review it when React is updated
- [Phase 02.2]: 02.2-09: Platform.watchHidden is the only source of "hidden or minimized"; installMotionPause turns it into data-motion=paused on html
- [Phase 02.2]: 02.2-10: 02.1-UI-SPEC.md and its preview describe the Estrelas + Vela look; the UI checker did not run again; the author checked the preview and approved it on 2026-12-26
- [Phase 02.2]: 02.2-11 (author, 2026-12-26, 'O original'): the Quicksand is the untouched variable .ttf of google/fonts, not the .woff2 (changes D-11); the file is never cut, converted or renamed, and OFL.txt stays beside it
- [Phase 02.2]: 02.2-11: a font is never inlined (assetsInlineLimit, .ttf and .woff2); ui-measure fails when the preload is not the file of the CSS or it is asked for twice, and mode text proves letters and labels at 360px
- [Phase 02.1]: 02.1-01: migration v5 (blocks, reply_to_seq, conversion of the old rows) is FROZEN; a later need goes in v6. A message is one event of type message with blocks; the channel is channelOf(event), and whatever depends on being text asks isTextBlock
- [Phase 02.1]: 02.1-01: an edit carries only texts, one per text block; replaceTexts (core blocks.ts) is the only way they enter a message, and another number of texts changes nothing
- [Phase 02.1]: 02.1-02: PROTOCOL_VERSION (core protocol.ts) is 3; the page declares it in the parameter v of GET /ws, checked before the ticket and refused with the same 401 ticket_invalid, and the constructor of TableRoom closes with 1012 a socket whose attachment has another one
- [Phase 02.1]: 02.1-02: a frame that changes shape raises PROTOCOL_VERSION and its copies in scripts/smoke.mjs and scripts/ui-measure.mjs; version 3 is not published until the deploy of 02.1-12, so plans before it stay in 3
- [Phase 02.1]: 02.1-03: the draft is a list of blocks; its rules are pure functions in features/composer/draftBlocks.ts and the slice has one reducer (draftChanged with blocks and removed)
- [Phase 02.1]: 02.1-03: removing a block with the X keeps the cursor of the box before; only Backspace sends it to the end. Focus after the '+' is done once the Radix menu has closed
- [Phase 02.1]: The touch area of Button is a centred 44px after: (24px on link), so a border never shortens it and no drawn size changes
- [Phase 02.1]: 02.1-05: a box that answers to Esc by itself carries data-owns-escape; the Sheet looks for it with closest, never for an id (plan 06 uses it on a composer with a reply)
- [Phase 02.1]: 02.1-06: the room holds StoredEvent (replyTo) and sends TableEvent (reply); core wireEvent is the only way between them, once per reader, through visibleTo
- [Phase 02.1]: 02.1-06: every reason an answer is refused gives the same 409 reply_unavailable; whispered originals are refused too until plan 07
- [Phase 02.1]: 02.1-06: PROTOCOL_VERSION stays at 3 although the event gained reply, because version 3 was never published
- [Phase 02.1]: 02.1-07: core replyParticipants is the one rule of who an answer to a whisper goes to; the room asks for exactly those people and the screen derives the locked 'Para:' from it on every render
- [Phase 02.1]: 02.1-07: only replyDraft.ts (pure) changes 'Para:' because of an answer; Draft.warned outlives the answer, and Draft.boxEpoch draws the boxes anew so the browser's Ctrl+Z never brings an erased secret back in front of other people
- [Phase 02.1]: 02.1-07: a new secret text of the leak test goes in secretsOf and a new read in READ_PATHS (helpers.ts); live copies are counted by event, since an answer also carries the edited text
- [Phase 02.1]: 02.1-08: core storyEndLoaded swaps the window of a session for its last page and hands over what waited, the edits of the old window and, when that window got to the end first, its later messages
- [Phase 02.1]: 02.1-08: useFeedScroll keeps only the face of the floating button and atBottom as state; whoever moves a list by code uses placeAt, or the move counts as the reader's and cancels what is on its way
- [Phase 02.1]: 02.1-08: perf exits 1 since the rows left the scroll (longest task at 6x from 899 to 116 ms): what is left is the ornaments' share of a frame, and whether that line should only warn is for the author; ui-measure.mjs was not changed
- [Phase 02.1]: 02.1-09: useMessageJump (after useFeedPaging) is the only way to take a reader to a message: 'Ver', the quote and 'Voltar para a resposta'; it moves the list with landAt, never with scrollTop
- [Phase 02.1]: 02.1-09: the search of a quoted original lives in createListJump, one per list, given by JumpContext; the way back lives above the lists (StoryTabs, ConversationPanel) and useWhileOpen throws it away when the session or the window changes
- [Phase 02.1]: 02.1-09: every failed jump gives the same sentence, whatever the reason; inside 'Sussurros' a jump marks no whisper as seen by itself, and one coming from 'História' marks only the one it opens on, like 'Ver'
- [Phase 02.1]: [02.1-10] The menu of a held message is drawn beside the article, not inside it, so a press in the menu never counts as a press on the message
- [Phase 02.1]: [02.1-10] messageOptions is the one list of what a seat can do with a message, read by the header and by the menu
- [Phase 02.1]: [02.1-10] One message of each list is in the Tab order (messageTurn); at the first and last message the arrows are left to the browser
- [Phase 02.1]: [02.1-11] The phone picture of the README is taken with touch emulated; the Conversa message measures 287px at 360px, not the 288px of the UI-SPEC

### Pending Todos

From the friend's feedback in the test of 2026-12-27 (`.planning/todos/pending/`); the phases are suggestions, not confirmed by the author:

- Botão para voltar à última mensagem: Phase 2.1, confirmed by the author; contract in 02.1-UI-SPEC.md, "Botão flutuante da lista".
- Nomes iguais na mesa e trocar o nome dentro dela: Phase 3.1; the author still has to choose.
- Mestre remove jogador e renomeia a mesa: Phase 3.1; in no phase nor requirement before.
- Recarregar a página troca a sessão que estava na tela: Phase 2.3, confirmed by the author on 2026-12-30 (D-48 in 02.3-CONTEXT.md).
- Responder e copiar um bloco específico: asked on 2026-12-30; the author still has to choose the phase, before Phase 3.
- Busca de mensagens: after v1 (SEED-006).
- **Before planning Phase 2.3**: the 10 items were discussed on 2026-12-27/28 (D-31 to D-47 in 02.3-CONTEXT.md). Run `/gsd-ui-phase 2.3` first, in three sessions (A help texts, errors and skeletons, done; B rail and hover light, done; C icons, campfire and sweep, missing). The app name is still open (D-46: Wispenna, Pennifa, Wispin, Gloamin): choose before the first installer of Phase 3.

### Blockers/Concerns

- [Phase 2]: REVIEW IN-03 (inbound frames) is closed by 02-05; revisit any other open IN-* finding that touches the feed before the phase ends.
- [Phase 2.2]: execution runs ONE WAVE PER SESSION (author, 2026-12-25): run `/gsd-execute-phase 2.2 --wave N`, then stop so she can /clear and switch /model before the next wave. Executors inherit the session's model. Model per wave (from each PLAN.md, "Model recommendation"):
  - Progress: wave 1 (01) closed on 2026-12-25, tracer approved by the author; wave 2 (02) closed on 2026-12-25; wave 3 (03, 04, 05) closed on 2026-12-25; wave 4 (06, 07) closed on 2026-12-25; wave 5 (08) closed on 2026-12-26; wave 6 (09, 10) closed on 2026-12-26; wave 7 (11) closed on 2026-12-26; next is wave 8: (12) Sonnet.
  - Wave 1 (01) Opus; wave 2 (02) Sonnet; wave 3 (03, 04, 05) Sonnet; wave 4 (06) Opus and (07) Sonnet; wave 5 (08) Sonnet; wave 6 (09) Opus and (10) Sonnet; wave 7 (11) Sonnet; wave 8 (12) Sonnet.
- [Phase 2]: complete on 2026-12-27 (02-VERIFICATION.md 5/5, 02-SECURITY.md, 02-REVIEW-10-16.md). For the next phases: a new read path on the server has to be added by hand to `READ_PATHS` (apps/server/test/helpers.ts), or the leak test does not see it; rolls must stay out of `EDITABLE_TYPES` (packages/core/src/edits.ts).
- [Phase 2.1]: on the air since 2026-12-30 (version 07e303ac), 12 of 12 plans, **not complete**: nine gaps in 02.1-UAT.md, diagnosed, not fixed. Decided by the author on 2026-12-30: the nine gaps are closed inside 2.1, and the code review and the verifier run once, after them. `/gsd-ui-phase 2.1` is done (02.1-UI-SPEC.md approved with the author's choices BA to BK; the separation of the messages, card, thin frame or only space, is chosen at a real table with a temporary item in the menu). Next: `/gsd-plan-phase 2.1 --gaps`, then `/gsd-execute-phase 2.1 --gaps-only`. A real beginner still has to try the "+". The commits after 48008a2 are not pushed.
- [Phase 2.1]: when it closes, take the README pictures again (author, 2026-12-27; see "Ao fechar esta fase" in ROADMAP.md).
- [Phase 2.2]: complete on 2026-12-27 (02.2-VERIFICATION.md 6/6, UAT with the author's ok on the computer and on the phone, version a0f94e41).
- [Tests with the friend]: he only wants to play for real after v1 (accounts and sheets are required for him), and is glad to keep testing. He sees no point in testing what is about to be replaced, such as seat recovery. He is not a beginner: the beginner check of the next phases needs somebody else.
- [Phase 2.1]: UI-SPEC approved; its colors, font and preview were updated in 02.2-10, and the author approved the preview on 2026-12-26 (02.1-UI-PREVIEW.html). Phase 3 context is gathered (03-CONTEXT.md).
- [Phase 2.2]: plan-checker warnings, plans left as they are (author's rule: replan only for blockers); pass them to the executors:
  - 02.2-06 Task 1 leaves apps/desktop/src/routes/TableScreen.test.tsx failing until Task 2 (menu label, ⋯ shown to everybody): update that file in Task 1 and run it in its verify.
  - 02.2-02 Task 2: tabs.tsx also has `focus-visible:outline-1 focus-visible:outline-ring`, which would keep a 1px focus outline on the tabs: remove both classes and check the focus of a tab on table-gm.
  - 02.2-09 Task 2: when the run with ornaments off breaks an absolute performance limit too, report it as the app's own cost and judge the ornaments by the difference.
  - 02.2-11 Task 2: the verify is written for the .woff2; if the author picks the .ttf, check that path and 124,824 bytes instead.
  - 02.2-12 Task 1: check:pins does not prove that no dependency came in; also diff package.json, apps/desktop/package.json and package-lock.json against the start of the phase (09ce676).
- [Phase 3]: Smart App Control / Kaspersky behavior on friends' machines is only known at the install rehearsal (on the author's machine Kaspersky put the exe in its restricted group until marked trusted; the friend played through the web build, so no friend has installed yet); the updater private key + password must be backed up outside the repo and the vaults.
- [Phase 4]: Template schema + safe evaluator need the two-system spike (Ordem Paranormal + generic as JSON) before any sheet UI.
- [Phase 7]: WebView2 hidden in the tray holding a WebSocket is unverified; spike before relying on tray toasts.

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 261216-q9y | Trocar cn() local pelo pacote cn@0.5.2 | 2026-12-16 | d4d760f | [261216-q9y-trocar-cn-local-pelo-pacote-cn-0-5-2](./quick/261216-q9y-trocar-cn-local-pelo-pacote-cn-0-5-2/) |
| 261217-hfx | Ajustes do teste manual: dica única no horário, rolagem suave em Novas mensagens, presença 150 s com varredura no socket mais antigo | 2026-12-17 | cbe6b5c | [261217-hfx-ajustes-do-teste-manual-dica-dupla-no-ho](./quick/261217-hfx-ajustes-do-teste-manual-dica-dupla-no-ho/) |
| 3 | Rolagem da janela inteira: sr-only do horário escapava do feed (relative no time e na linha de participante) | 2026-12-17 | 118a3c9 | — |
| 261217-ne4 | Conexão tolerante em rede lenta (2 pongs, 10 s para abrir, carência de 3 s na faixa) e ação em lilás #E29ED6 | 2026-12-17 | e642b53 | [261217-ne4-conexao-mais-tolerante-em-rede-lenta-e-a](./quick/261217-ne4-conexao-mais-tolerante-em-rede-lenta-e-a/) |
| 5 | Testes do servidor instáveis: testTimeout 15 s no apps/server | 2026-12-17 | 514c675 | — |
| 6 | Teste de regressão dos cabeçalhos de segurança da versão web (public/_headers), decisão do item 5 do 01-UAT | 2026-12-17 | e143afd | — |
| 7 | Stack do .claude/CLAUDE.md atualizada (React/TS/Tailwind, Vitest 5, contas na 3.1) e .gsd/ no .gitignore | 2026-12-18 | 15d5b14 | — |
| 8 | Nome de quem recuperou o lugar sem número: o lugar inativo é que leva o (2) (distinctNames, decisão da autora) | 2026-12-23 | 7d5c656 | — |
| 9 | Ajustes pedidos no teste da Fase 2: balão Sessões que ficava preso, lápis de edição só no hover da mensagem, botão Voltar no lugar de Voltar sem abrir | 2026-12-24 | 5f9252a | — |
| 10 | No toque, segurar a mensagem mostra as opções dela (lápis e futuras); dica Editar não fica presa depois de editar | 2026-12-24 | d34c7e9 | — |
| 11 | Copiar texto da mensagem no toque, ao lado do lápis | 2026-12-24 | 2a9f95f | — |
| 12 | Ajustes do teste da Fase 2.2: contorno de foco só ao navegar pelo teclado, folga do botão do trilho e da pílula das abas | 2026-12-27 | ed58b14, 81c8f06, db484d9 | — |
| 13 | Abas do mestre viram dois botões no estilo do Enviar, alinhados com as mensagens | 2026-12-27 | 8259390 | — |
| 14 | Teste de desempenho: a linha maior tarefa de todas do ui-measure perf só avisa | 2026-12-29 | 04dc67a | — |
| 15 | Testes de limite não falham mais na virada do minuto | 2026-12-30 | f2b2d36 | — |
| 16 | Cabeçalho sem linha vazia com mouse em janela estreita | 2026-12-30 | c6d97f7 | — |

### Roadmap Evolution

- Phase 3.1 inserted after Phase 3: Contas de usuário: conta obrigatória (e-mail e senha, Discord, Google), vários aparelhos por pessoa; decidido na discussão da Fase 2
- Phase 2.1 inserted after Phase 2: Mensagens em blocos (ação + fala na mesma mensagem) e responder mensagens; decidido na discussão da Fase 3, antes dos dados para a rolagem já nascer como bloco
- Phase 2.2 inserted after Phase 2: Visual padrão Estrelas + Vela no app, com enfeites ligados por padrão e opção de desligar; roda antes da 2.1 (autora, 2026-12-25)
- Phase 2.3 inserted after Phase 2: Celular, carregando e textos: metade do que a autora decidiu para a 2.1 em 2026-12-27; roda depois da 2.1 e antes da 3
- Phase 2.4 inserted after Phase 2: Responder e copiar um bloco: pedido de um amigo no teste da 2.1; roda depois da 2.3 e antes da 3, para a rolagem já nascer podendo ser respondida

## Deferred Items

Items acknowledged and deferred at milestone close, most recent first:

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| *(none)* | | | | |

## Session Continuity

Last session: 2026-12-30T10:41:22.700Z
Stopped at: Phase 2.1 UI-SPEC approved
Resume file: .planning/phases/02.1-mensagens-em-blocos-e-respostas/02.1-UI-SPEC.md
