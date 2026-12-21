# Phase 2: Feed completo e segredos por assento - Pattern Map

**Mapped:** 2026-12-19
**Files analyzed:** 66 (new and modified, tests grouped by file)
**Analogs found:** 62 / 66 (4 partial or none, see "No Analog Found")

Line numbers were read from the live code at commit `69e589a`. Excerpts marked "existing" are copied from the repo. New file names under `apps/desktop/src/features/` are proposals (the RESEARCH only fixes the folder names); the planner may rename them.

## Read first: where the live code conflicts with the research or UI-SPEC

These were found while checking the code. Each one needs a place in a plan.

| # | Finding | Evidence | What to do |
|---|---------|----------|------------|
| 1 | **`PUT` is not allowed by CORS.** RESEARCH proposes `PUT /read-cursor`. The installed app is cross-origin, so its preflight would fail, while the web version (same origin) would work and hide the bug. | `apps/server/src/http/cors.ts:14` `allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"]`; `apps/desktop/src/services/api.ts:43` `type Method = "GET" \| "POST" \| "PATCH" \| "DELETE"` | Simplest: use `POST /read-cursor`. Otherwise add `PUT` in both places and in `apps/server/test/cors.test.ts` |
| 2 | **`seat_moved` would read as "no connection"** on S5. | `apps/desktop/src/routes/openErrorKind.ts:10-12` returns `"offline"` for every code except `not_member` / `table_not_found` | Add a third kind (`"seatMoved"`) and its state in `TableScreen.tsx:198-218` |
| 3 | **Story draft is local state** and is lost when the composer is swapped for the "closed session" notice. The UI-SPEC keeps the draft per table. | `apps/desktop/src/features/composer/Composer.tsx:41` `useState("")` | Move the draft to `composerSlice` (per table and channel), same shape as `modeByTable` |
| 4 | **"Conectado de novo." shows before recovery ends.** The UI-SPEC wants it only after catch-up. | `apps/desktop/src/services/socket.ts:93` dispatches `connectionOpened` on `open`, before the read | Dispatch it after the catch-up loop on reconnections (decide what a failed catch-up does) |
| 5 | **Inactive seats inflate the participants list**, not only `playerCount`. | `ParticipantsPanel.tsx:42` uses `seats.length`; `order.ts:27-40` maps every seat | Filter `status === "active"` in `groupSeats` and in the total. Keep all seats in `buildFeedRows`' name map |
| 6 | **The preview test asserts the exact key set**, so adding `kind` breaks it on purpose. | `apps/server/test/invites.test.ts:41` | Update the test in the same task as the union; keep it exact (it guards ACCS-02) |
| 7 | **`loadMyTables` returns the array itself**, and `StartGate` reads `.length` from it. | `tablesSlice.ts:16-19`, `StartGate.tsx:38-45` | If the thunk starts returning `{ tables, moved }`, change `StartGate` too |
| 8 | **`upsertMembership` does not touch extra columns on conflict.** | `Directory.ts:110-111` `DO UPDATE SET table_name = ..., role = ...` | Add `moved_at = NULL` so a later normal join brings the table back |
| 9 | **Two snapshot reads happen on every first open** (thunk and socket). | `TableScreen.tsx:116-121`, `socket.ts:97` | Keep "socket first, read second"; `snapshotLoaded` must stay idempotent with the new windows |
| 10 | **The install guide does not exist yet** (D-32 asks for a warning in it). | No guide in the repo; `01-03-PLAN.md:192` leaves it for Phase 3. `README.md:98-100` is the only Windows notice | Put the GM warning in the README now; the Phase 3 guide repeats it |
| 11 | **`style` is a lint error** in app components. | `eslint.config.js`, `appTextGuard` | Popover height must be a class: `h-(--radix-popper-anchor-height)`, as `tooltip.tsx:42` does with `origin-(--radix-...)` |

## File Classification

### packages/core

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `packages/core/src/visibility.ts` (new) | utility (rule) | transform | `packages/core/src/seats.ts` | exact |
| `packages/core/src/chapters.ts` (new) | utility + schema | transform | `packages/core/src/invite.ts` | exact |
| `packages/core/src/edits.ts` (new) | utility + schema | transform | `packages/core/src/messages.ts` + `events.ts` | exact |
| `packages/core/src/sync.ts` (new) | utility + schema | transform | `packages/core/src/events.ts` (`mergeEvents`) | role-match |
| `packages/core/src/unread.ts` (new) | utility | transform | `packages/core/src/presence.ts` | role-match |
| `packages/core/src/recovery.ts` (new) | utility + schema | transform | `packages/core/src/invite.ts` (`inviteStatus`) | exact |
| `packages/core/src/{events,messages,seats,protocol,errors,text,limits,commands,index}.ts` (mod) | schema / config | transform | themselves | exact |
| `packages/core/test/{visibility,chapters,edits,sync,unread,recovery}.test.ts` (new) | test | transform | `packages/core/test/seats.test.ts`, `events.test.ts` | exact |
| `packages/core/test/{events,messages,seats,protocol,text,commands}.test.ts` (mod) | test | transform | themselves | exact |

### apps/server

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `apps/server/src/rooms/TableRoom.ts` (mod) | service (Durable Object) | CRUD + pub-sub | itself: `postMessage`, `setInvite`, `join`, `broadcast` | exact |
| `apps/server/src/rooms/migrations.ts` (mod) | migration | batch | itself | exact |
| `apps/server/src/rooms/Directory.ts` (mod) | service (Durable Object) | CRUD | itself: `upsertMembership`, `listTables` | exact |
| `apps/server/src/http/routes/tables.ts` (mod) | route | request-response | itself: `POST /messages`, `GET /snapshot` | exact |
| `apps/server/src/http/routes/chapters.ts` (new) | route | request-response | `routes/tables.ts:103-124` | exact |
| `apps/server/src/http/routes/recovery.ts` (new) | route | request-response | `routes/tables.ts:63-109` (invite get/create/revoke) | exact |
| `apps/server/src/http/routes/invites.ts` (mod) | route | request-response | itself | exact |
| `apps/server/src/http/auth.ts` (mod, optional auth) | middleware | request-response | `requireDevice` in the same file | exact |
| `apps/server/src/http/ratelimit.ts` (mod) | middleware | request-response | `limitWritesByDevice` in the same file | exact |
| `apps/server/src/http/{app,cors}.ts`, `src/index.ts` (mod) | config | request-response | themselves | exact |
| `apps/server/test/helpers.ts` (mod) | test utility | request-response | itself | exact |
| `apps/server/test/leak.test.ts` (new) | test | pub-sub | `apps/server/test/ws.test.ts` | role-match |
| `apps/server/test/{chapters,edits,conversation}.test.ts` (new) | test | CRUD | `apps/server/test/messages.test.ts` | exact |
| `apps/server/test/recovery.test.ts` (new) | test | CRUD | `apps/server/test/invites.test.ts`, `join.test.ts` | exact |
| `apps/server/test/{catchup,socket-inbound}.test.ts` (new) | test | pub-sub | `apps/server/test/ws.test.ts`, `presence.test.ts` | role-match |
| `apps/server/test/migration.test.ts` (new) | test | batch | none (pieces in `unknown-table.test.ts`) | partial |
| `apps/server/test/{messages,ws,invites,me,unknown-table}.test.ts` (mod) | test | request-response | themselves | exact |

### apps/desktop

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/services/api.ts` (mod) | service | request-response | itself: `postMessage`, `getInvite` | exact |
| `src/services/socket.ts` (mod), `src/services/sync.ts` (new) | service | streaming | `socket.ts:89-128` | exact |
| `src/services/prefs.ts` (mod: whispers seen by the GM) | utility | file-I/O (localStorage) | itself: `getLastOpenedMap` | exact |
| `src/store/tableSlice.ts` (mod) | store | event-driven | itself | exact |
| `src/store/composerSlice.ts` (mod) | store | event-driven | itself: `modeByTable` | exact |
| `src/store/tablesSlice.ts` (mod) | store | request-response | itself | exact |
| `src/components/ui/{tabs,popover,checkbox,dropdown-menu}.tsx` (new) | component (shadcn copy) | event-driven | `components/ui/tooltip.tsx`, `toggle.tsx` | exact |
| `src/features/feed/{FeedList,FeedItem,MessageItem,SystemLine,EmptyFeed,rows}` (mod) | component / utility | event-driven | themselves | exact |
| `src/features/conversation/{ConversationPanel,ConversationItem}.tsx` (new) | component | event-driven | `features/feed/FeedList.tsx`, `MessageItem.tsx` | exact |
| `src/features/conversation/ConversationComposer.tsx` (new) | component | request-response | `features/composer/Composer.tsx` | exact |
| `src/features/composer/Composer.tsx` (mod), `StoryNotice.tsx` (new) | component | request-response | `Composer.tsx`, `EmptyFeed.tsx` | exact / role-match |
| `src/features/whisper/{RecipientPicker.tsx,labels.ts}` (new) | component / utility | event-driven | `Composer.tsx:111-136` (choice), `participants/order.ts` (pure list) | partial |
| `src/features/chapters/{OpenChapterDialog,ChapterTitleDialog}.tsx` (new) | component | request-response | `features/identity/NameDialog.tsx` | exact |
| `src/features/chapters/{ChapterRail,ChapterList}.tsx` (new) | component | event-driven | none for hover behavior; rows from `ParticipantRow.tsx` | partial |
| `src/features/chapters/labels.ts` (new) | utility | transform | `participants/order.ts`, `lib/format.ts` | exact |
| `src/features/edit/EditBox.tsx` (new) | component | request-response | `Composer.tsx` (send, retry, counter) | role-match |
| `src/features/edit/VersionsDialog.tsx` (new) | component | request-response | `features/invite/InviteDialog.tsx` (load, retry) | exact |
| `src/features/recovery/RecoveryDialog.tsx` (new) | component | request-response | `features/invite/InviteDialog.tsx` | exact |
| `src/features/participants/{ParticipantRow,ParticipantsPanel,order}` (mod) | component / utility | event-driven | themselves | exact |
| `src/features/table/TableMenu.tsx` (new, M1) | component | event-driven | `TableScreen.tsx:33-75` + `ConfirmInviteAction.tsx` | role-match |
| `src/routes/{TableScreen,JoinScreen,TablesScreen,StartGate}.tsx`, `openErrorKind.ts` (mod) | route | request-response | themselves | exact |
| `src/strings.ts`, `src/index.css`, `src/lib/format.ts` (mod) | config / utility | transform | themselves | exact |
| matching `*.test.ts(x)` | test | - | `InviteDialog.test.tsx`, `FeedList.test.tsx`, `socket.test.ts`, `tableSlice.test.ts` | exact |

### Scripts and docs

| File | Role | Data Flow | Closest Analog | Match Quality |
|------|------|-----------|----------------|---------------|
| `scripts/smoke.mjs`, `scripts/skeleton-check.mjs` (mod) | utility | request-response | themselves | exact |
| `README.md` (mod, D-32 warning) | docs | - | `README.md:98-100` | exact |

`.github/workflows/ci.yml` needs no change: `npx vitest run` already picks up new tests, so `leak.test.ts` runs in CI (D-26).

---

## Pattern Assignments: packages/core

### `packages/core/src/visibility.ts` (rule, transform)

**Analog:** `packages/core/src/seats.ts`. One small pure function with a decision comment; `z` always from `"./zod"`.

Existing, lines 19-29:
```typescript
export type SeatAction = "post:narration" | "post:action" | "post:speech" | "invite:manage";

const ALLOWED: Record<Role, readonly SeatAction[]> = {
	gm: ["post:narration", "invite:manage"],
	player: ["post:action", "post:speech"],
};

/** D-09: what each seat may do. The server is the only place where this decides anything. */
export function can(seat: Pick<Seat, "role">, action: SeatAction): boolean {
	return ALLOWED[seat.role].includes(action);
}
```

- New actions go in this union and this record: `"post:ooc"` (both roles), `"chapter:manage"` and `"seat:recover"` (GM).
- `seatSchema` (lines 7-13) gains `status`. Do not add the device id: it never leaves the server.
- Contract for `visibleTo`: RESEARCH, Pattern 1.

### `packages/core/src/recovery.ts` and `chapters.ts`

**Analog:** `packages/core/src/invite.ts`. A record type, a status enum, a pure status function that receives `now`, then the response schemas.

Existing, lines 65-87:
```typescript
export type InviteRecord = {
	code: string;
	createdAt: number;
	expiresAt: number;
	revokedAt: number | null;
};

export const inviteStatusSchema = z.enum(["ok", "expired", "revoked", "full"]);
export type InviteStatus = z.infer<typeof inviteStatusSchema>;

export function inviteStatus(invite: InviteRecord, now: number, playerCount: number): InviteStatus {
	if (invite.revokedAt !== null) return "revoked";
	if (now >= invite.expiresAt) return "expired";
	if (playerCount >= MAX_PLAYERS) return "full";
	return "ok";
}

/** A code as it arrives from a URL or a form: normalized, then checked against the alphabet. */
export const inviteCodeSchema = z.string().transform(normalizeInviteCode).refine(isValidInviteCode);
```

- Reuse `inviteCodeSchema`, `formatInviteCode` (44), `generateInviteCode` (52) as they are (D-21). No second code format.
- `now >= expiresAt` means expired. Keep that boundary for the 24 h code.
- `RECOVERY_TTL_MS` goes in `limits.ts` next to `INVITE_TTL_MS` (line 11), with a comment like its neighbours. Page size, catch-up size and the D-33 cap go there too.
- `invitePreviewSchema` (90-95) becomes a union by `kind`.
- **Chapter title:** copy `boundedName` (`commands.ts:6-14`). It is not exported and requires at least 1 character, while a chapter title may be empty, so the empty case needs its own rule.

### `packages/core/src/edits.ts` and the `messages.ts` change

**Analog:** `packages/core/src/messages.ts`, lines 15-26:
```typescript
export const messageTextSchema = z
	.string()
	.transform(normalizeText)
	.refine((text) => {
		const length = countChars(text);
		return length >= 1 && length <= MAX_MESSAGE_CHARS;
	});

/** Body of POST /api/tables/:tableId/messages. Any other field is rejected. */
export const postMessageSchema = z
	.object({ type: messageTypeSchema, text: messageTextSchema, clientCmdId: clientCmdIdSchema })
	.strict();
```

- `editMessageSchema` = `messageTextSchema` + `clientCmdIdSchema`, `.strict()`. With `.strict()`, a client that sends an audience on an edit is refused (Pitfall 5).
- Recipient ids use `uuidSchema` (`commands.ts:23`), which lowercases.
- `ACTION_FOR` (37-41) is a `Record<MessageType, SeatAction>`: adding `ooc` to the type forces its permission at compile time.

### `packages/core/src/sync.ts`

**Analog:** `mergeEvents`, `packages/core/src/events.ts:28-36`. Reuse it for every window; do not write a second merge.
```typescript
export function mergeEvents(
	current: readonly TableEvent[],
	incoming: readonly TableEvent[],
): TableEvent[] {
	const bySeq = new Map<number, TableEvent>();
	for (const event of current) bySeq.set(event.seq, event);
	for (const event of incoming) bySeq.set(event.seq, event);
	return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}
```
Style: `readonly` inputs, new array out, inputs never mutated (there is a test for it, `events.test.ts:28`).

### `packages/core/src/unread.ts`

**Analog:** `computePresence`, `packages/core/src/presence.ts:25-42`: pure, plain data in, no clock or I/O inside.

### `packages/core/src/errors.ts` (modified)

Lines 4-34: add each code to `ERROR_CODES` and to `HTTP_STATUS` (a `Record`, so a missing status does not compile). Every status the RESEARCH proposes is already in the union (400, 401, 403, 404, 409, 410, 429, 500). `errorText` in `apps/desktop/src/strings.ts:218` must get the pt-BR copy **in the same task**, or the desktop typecheck fails.

### `packages/core/src/protocol.ts` (modified)

Lines 10-15: every variant carries `v: z.literal(1)`. Change all to 2 together and add `chapters`. Put the shared `SEAT_MOVED_CLOSE` constant here. The version test at `protocol.test.ts:24-29` uses `v: 2` as the **invalid** example, so it must be inverted.

### `packages/core/src/text.ts` (modified, IN-01)

`normalizeText` (2-4) is used by the server schema and by the client counter. Change the function itself, never only one caller. Keep ZWJ (Pitfall 11).

### `packages/core/src/index.ts` (modified)

Add `export * from "./visibility";` and the others. The `./zod` import stays first (lines 1-6).

### Core tests

**Analog:** `packages/core/test/seats.test.ts` (permission matrix) and `events.test.ts:4-10` (event factory). Import from `"../src/index"`, name the decision in `describe`:
```typescript
const ACTIONS: SeatAction[] = ["post:narration", "post:action", "post:speech", "invite:manage"];

describe("can (D-09)", () => {
	it("lets the GM narrate and manage invites, nothing else", () => {
		const allowed = ACTIONS.filter((action) => can({ role: "gm" }, action));
		expect(allowed).toEqual(["post:narration", "invite:manage"]);
	});
```
`seats.test.ts` lists every action by hand: new actions must be added to `ACTIONS` or the test passes without checking them.

---

## Pattern Assignments: apps/server

### `apps/server/src/rooms/TableRoom.ts` (Durable Object, CRUD + pub-sub)

**Command with an idempotent event** (analog: `postMessage`, lines 299-331). Use for whisper, OOC, edit and open chapter:
```typescript
postMessage(deviceId: string, raw: unknown, now: number): Result<TableEvent> {
	const parsed = postMessageSchema.safeParse(raw);
	if (!parsed.success) return fail("invalid_input");
	const { type, text, clientCmdId } = parsed.data;

	if (!this.meta()) return fail("table_not_found");
	const seat = this.seatOf(deviceId);
	if (!seat) return fail("not_member");
	if (!can(seat, actionForMessageType(type))) return fail("forbidden");

	const existing = this.sql
		.exec<EventRow>(
			`SELECT ${EVENT_COLUMNS} FROM events WHERE seat_id = ? AND client_cmd_id = ?`,
			seat.id,
			clientCmdId,
		)
		.toArray()[0];
	if (existing) return ok(toEvent(existing));
	// INSERT ... RETURNING, then broadcast, then ok(event)
```
Order to keep: parse, table, seat, permission, idempotency, write, send. Put the idempotency check **before** the "chapter open" check, so a retry that arrives after the session closed still returns the stored event.

**Command with several writes** (analog: `setInvite`, lines 195-215): `hasSchema` guard, then `transactionSync` with the permission check inside.
```typescript
if (!this.hasSchema) return fail("table_not_found");
return this.ctx.storage.transactionSync(() => {
	const allowed = this.checkInviteManager(deviceId);
	if (!allowed.ok) return allowed;
```

**Events sent after the commit** (analog: `join`, lines 241-291). The event is captured in an outer variable and sent once the transaction returned:
```typescript
let joinedEvent: TableEvent | null = null;
const result = this.ctx.storage.transactionSync((): Result<JoinOutcome> => { /* ... */ });

// After the commit: everyone already at the table sees the new seat and the system line.
if (joinedEvent) {
	this.broadcast({ v: 1, type: "events", events: [joinedEvent] });
	this.broadcast({ v: 1, type: "seats", seats: this.seats() });
}
return result;
```
`transactionSync` does not roll back on a returned `fail(...)`, only on a throw. So run every check before the first write.

**GM-only check** (analog: `checkInviteManager`, lines 583-592). Generalize it to take the action instead of copying it twice for `"chapter:manage"` and `"seat:recover"`.

**Live path** (analog: `broadcast`, lines 536-546). `fanOutEvents` keeps its loop, the `readyState` check and the per-socket `try/catch`, but filters and serializes per seat:
```typescript
for (const ws of this.ctx.getWebSockets()) {
	if (ws.readyState !== WebSocket.OPEN) continue;
	try {
		ws.send(data);
	} catch {
		// The socket died between the check and the send; its close handler cleans up.
	}
}
```
The seat comes from `ws.deserializeAttachment() as SocketAttachment | null` (line 509). Only two calls send events today, 287 and 329. After the change, `type: "events"` must appear only inside `fanOutEvents`; a grep can check it.

**Read path:** `snapshot` (475-496) selects every event with no filter at 485-488. Replace with `readVisible`.

**Socket handlers:** `webSocketMessage` (IN-03) goes next to `webSocketClose` (414-421), with the same `try { ws.close(...) } catch {}`. Closing a moved seat's sockets: `this.ctx.getWebSockets(seatId)` works because sockets are tagged at line 401.

**Row mapping:** `EventRow` (48), `EVENT_COLUMNS` (62) and `toEvent` (87-93) change together. `SeatRow.device_id` (42) becomes `string | null`.

**Every seat query that must be reviewed for `status` and the moved seat:**

| Line | Query | Change |
|------|-------|--------|
| 249 | `join`: seat by device | An inactive seat has `device_id` NULL, so it never matches |
| 341 | `renameSeat` | Same |
| 461 | `preview`: GM name | None |
| 480, 560, 586 | `snapshot`, `seatOf`, `checkInviteManager` | Use one helper that answers `seat_moved` when `seat_moves` has the device, else `not_member` |
| 551 | `seats()` | Return `status` (inactive included, for author names) |
| 577 | `playerCount` | `AND status = 'active'` |

In `join`, a device that lost its seat and joins again with the group invite must have its `seat_moves` row removed, or it keeps getting `seat_moved`. `seatOf` finding a seat first also covers it.

### `apps/server/src/rooms/migrations.ts` (migration, batch)

**Analog:** itself, lines 93-110. Append one array of statements per version; never edit v1 to v3.
```typescript
// v3 (plan 01-06): one-time WebSocket tickets. In SQL, not memory, so a ticket issued just
// before the object hibernates still works (Open Question 7). Single use, 60 s lifetime.
[
	`CREATE TABLE ws_tickets (
		ticket TEXT PRIMARY KEY,
		seat_id TEXT NOT NULL,
		expires_at INTEGER NOT NULL
	)`,
],
```
- `runMigrations` (20-29) runs each string with `sql.exec` in one transaction with the version bump. Use one statement per string.
- `events` has `UNIQUE (seat_id, client_cmd_id)` (line 90). NULL ids do not collide, so system events keep `client_cmd_id` NULL.
- SQL for v4 and Directory v3: RESEARCH, "Runtime State Inventory".

### `apps/server/src/rooms/Directory.ts` (Durable Object, CRUD)

**Analog:** `upsertMembership` (102-119) for `moveMembership`; `listTables` (122-136) for the `moved` list.
```typescript
this.sql.exec(
	`INSERT INTO memberships (device_id, table_id, table_name, role, joined_at) VALUES (?, ?, ?, ?, ?)
	 ON CONFLICT (device_id, table_id) DO UPDATE SET table_name = excluded.table_name, role = excluded.role`,
```
- `listTables` needs `AND moved_at IS NULL`, and a second query for the moved ones.
- `renameDevice` (139-151) lists tables to rename. Exclude moved rows to save calls (the rename would be a no-op there anyway).
- `moveMembership` writes two rows: wrap it in `this.ctx.storage.transactionSync`.
- `allocateInviteCode` (72) and `releaseInviteCode` (89) are reused unchanged.

### `apps/server/src/http/routes/chapters.ts` (new) and `tables.ts` (modified)

**Analog:** `POST /:tableId/messages`, `apps/server/src/http/routes/tables.ts:112-124`
```typescript
tables.post("/:tableId/messages", limitByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");

	const parsed = postMessageSchema.safeParse(await readJson(c));
	if (!parsed.success) return errorResponse(c, "invalid_input");
	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	const posted = await room.postMessage(c.var.device.deviceId, parsed.data, Date.now());
	if (!posted.ok) return errorResponse(c, posted.error);
	return c.json({ event: posted.value }, 201);
});
```
Imports, lines 1-13: `Hono`, schemas from `@rpg/core`, `type AppEnv` from `"../app"`, helpers from `"../errors"`, limits from `"../ratelimit"`.

- `:n`, `:seq` and query values (`after`, `before`) are strings: parse them with a core schema, never `Number()` alone.
- Short answers use `respond(c, result)` (line 60).
- A new router file is mounted in `apps/server/src/index.ts:25-28`. A second `app.route("/api/tables", chapters)` works with Hono.
- No change to `isPublic` (`index.ts:11-16`): every new route needs the token.

### `apps/server/src/http/routes/recovery.ts` (new)

**Analog:** the three invite routes, `tables.ts:63-109`. The key part is allocate, then release on failure (87-99):
```typescript
const allowed = await room.canManageInvites(deviceId);
if (!allowed.ok) return errorResponse(c, allowed.error);

const now = Date.now();
const directory = c.env.DIRECTORY.getByName("directory");
const allocated = await directory.allocateInviteCode(tableId.data, now);
if (!allocated.ok) return errorResponse(c, allocated.error);

let invite: Result<ActiveInvite> | undefined;
try {
	invite = await room.setInvite(deviceId, allocated.value.code, now);
} finally {
	if (!invite?.ok) await directory.releaseInviteCode(allocated.value.code);
}
```
The read-only check comes first so that a refused call writes nothing to the Directory (WR-02). Here it also checks that the target is an active player seat.

### `apps/server/src/http/routes/invites.ts` (modified)

Preview (13-23) and join (30-55) keep their URLs. Join already does "room decides, then Directory index, both idempotent" (41-54); the recovery branch calls `moveMembership` at the same point. The route needs the old device id from the room's outcome: keep it out of the JSON answer.

### `apps/server/src/http/auth.ts` (modified: optional device on preview)

**Analog:** `requireDevice`, lines 7-18. Extract the header parse plus hash lookup into a function that returns the device or `null`; `requireDevice` and the preview route both call it. Do not set `c.var.device` in the optional case (its type says it is always present).

### `apps/server/src/http/ratelimit.ts` (modified)

**Analog:** `limitWritesByDevice`, lines 44-50. New buckets are the same binding with a key prefix (`read:`, `cursor:`):
```typescript
const { success } = await c.env.MESSAGE_LIMITER.limit({
	key: `write:${c.var.device.deviceId}`,
});
```
Edits use `limitByDevice` (message budget) or their own prefix. Each limit is 60 per 60 s per device, so the catch-up cap (D-33, about 5 pages) fits.

### `apps/server/src/http/app.ts` (modified, IN-04)

Line 52: `app.notFound((c) => c.json({ error: "table_not_found" }, 404));`. The new `not_found` code changes this line.

### `apps/server/test/helpers.ts` (modified)

**Analog:** `connect`, `waitFor`, `createInvite` in the same file.
```typescript
export type Client = { ws: WebSocket; messages: ServerMessage[]; texts: string[] };
```
- The leak test needs raw frames: push `event.data` to a new `rawFrames: string[]` **before** `JSON.parse`, because the assertion runs on raw text.
- `tableWithPlayer` is copied in `ws.test.ts:25` and `messages.test.ts:32`. With 8 new files that need seats, add a shared helper (GM plus N named players).

### `apps/server/test/leak.test.ts` (new, D-26)

**Analog:** `ws.test.ts:44-69`. Proof of absence pattern: wait until the allowed sockets got it, then a short wait, then assert the other did not.
```typescript
await waitFor(() => gmSocket.messages.some(isNarration));
await waitFor(() => playerSocket.messages.some(isNarration));
await sleep(500);
expect(otherSocket.messages.filter((m) => m.type !== "presence")).toEqual([]);
```
Better than a fixed `sleep`: after the whisper, post a public message and wait for it on the third seat's socket. Frames arrive in order, so once it is there the absence of the whisper is proven, and faster.

### `apps/server/test/recovery.test.ts` (new)

**Analog:** `invites.test.ts:17-23`, expiry by writing SQL straight into the room:
```typescript
await runInDurableObject(stub, async (_instance: TableRoom, state) => {
	state.storage.sql.exec("UPDATE invites SET expires_at = ?", Date.now() - 1000);
});
```
Rate limits apply: use a fresh IP per call (`helpers.ts` does it through `nextIp`).

### `apps/server/test/migration.test.ts` (new, partial analog)

No migration test exists. Pieces that exist: `runInDurableObject` with a raw stub (`unknown-table.test.ts:8-15`), the exported `runMigrations` and `TABLE_ROOM_MIGRATIONS`, and `evictDurableObject` from `"cloudflare:test"` (declared in `node_modules/@cloudflare/vitest-plugin/types/cloudflare-test.d.ts:69`).

Suggested sequence (not yet run):
1. `runInDurableObject(stub, ...)` on a new id: `runMigrations(state.storage, TABLE_ROOM_MIGRATIONS.slice(0, 3))`, then insert v3 rows.
2. `evictDurableObject(stub)`, so the constructor runs again. It migrates because `_meta` now exists (`TableRoom.ts:113-117`).
3. Read the snapshot and the raw tables.

Cases: table with story messages (D-31), table with only system events (D-36).

### `apps/server/test/{catchup,socket-inbound}.test.ts` (new)

**Analogs:** `presence.test.ts:140-165` (changing socket attachments and checking a close) and `helpers.ts` (`texts` collects `"pong"`).

### Existing server tests that break

- `messages.test.ts` and `ws.test.ts` post a story message with no chapter (`no_open_chapter`). `ws.test.ts:62` expects `v: 1`.
- `ws.test.ts:171-210` counts writes exactly (59 left after the table is created). If `openChapter` uses the write budget, the count changes.
- `unknown-table.test.ts:29-35` lists every authenticated table route: **add each new route** (it guards CR-01, a made-up id must write nothing).

---

## Pattern Assignments: apps/desktop

### `src/services/api.ts` (service, request-response)

**Analog:** lines 180-190. One thin function per route, schema from core, `encodeURIComponent` on every path value:
```typescript
export function postMessage(
	tableId: string,
	body: { type: MessageType; text: string; clientCmdId: string },
): Promise<PostedMessage> {
	return apiFetch(
		"POST",
		`/api/tables/${encodeURIComponent(tableId)}/messages`,
		postedMessageSchema,
		body,
	);
}
```
Any 401 except `ticket_invalid` forgets the device (106-111), so `seat_moved` must never be a 401.

### `src/services/socket.ts` (service, streaming) and `sync.ts`

**Analog:** lines 89-128. Keep `current()` (73), `stopped` (42) and the "socket first, read second" order:
```typescript
socket.addEventListener("open", () => {
	if (!current()) return;
	stopHeartbeat();
	pingTimer = setInterval(ping, PING_INTERVAL_MS);
	dispatch(connectionOpened(Date.now()));
	getSnapshot(tableId)
		.then((snapshot) => {
			if (!stopped) dispatch(snapshotLoaded(snapshot));
		})
		.catch(() => {
			// The next reconnection reloads it; the feed already on screen stays.
		});
});
```
- The catch-up loop has several awaits: check `current()` after **each** one, so a loop from an old socket stops.
- The empty `.catch` is no longer enough: `seat_moved` must stop the connection, and a failed page needs a retry (the socket stays open, so "the next reconnection" may not come).
- Socket options are at line 71 (`maxEnqueuedMessages`, `connectionTimeout`): add `shouldReconnectOnClose` there. The ticket provider is at 64-67.
- The message branch at 125-127 ends in a bare `else` for presence. Add `chapters` as an explicit case or it is read as presence.
- `connectTable` returns the stop function (156-161); `TableScreen.tsx:121` depends on it.

### `src/store/tableSlice.ts` (store, event-driven)

**Analog:** itself. Every reducer drops data for another table first (CR-51), lines 82-85:
```typescript
eventsReceived: (state, action: PayloadAction<{ tableId: string; events: TableEvent[] }>) => {
	if (!isCurrent(state, action.payload.tableId)) return;
	state.events = mergeEvents(state.events, action.payload.events);
},
```
- Every new payload carries `tableId`. Chapter pages also carry the chapter number: the person may have switched session while the page loaded.
- New async reads copy the `openTable` thunk (41-61) with `rejectWithValue(error.code)`.
- `openTable.pending` (97-106) resets with `Object.assign(state, initialState)`: new fields must be in `initialState`.
- The slice stays thin; routing and cursor rules are core functions.

### `src/store/composerSlice.ts` (store)

**Analog:** itself, lines 6-21 (`modeByTable`). Whisper target, draft, last tab: same `Record<tableId, ...>`, memory only.

### `src/services/prefs.ts` (GM's seen whispers)

**Analog:** `getLastOpenedMap` (26-40): key scoped by server host, read that never throws, every value validated.

### `src/components/ui/{tabs,popover,checkbox,dropdown-menu}.tsx` (new)

**Analog:** `components/ui/tooltip.tsx` (portal content) and `toggle.tsx` (simple control):
```typescript
import * as React from "react"
import { cn } from "cn"
import { Tooltip as TooltipPrimitive } from "radix-ui"
```
- Imports come from `"cn"` and `"radix-ui"`, not `@/lib/utils` or `@radix-ui/react-*`.
- Replace `font-medium` with `font-semibold`. Visible text (`sr-only` too) comes from `strings.ts`, as in `dialog.tsx:75`.
- Dialogs and sheets use `z-50`. The session list is `z-30`, so its `PopoverContent` needs the class overridden.
- If `npx shadcn view` asks for another package, stop: new dependencies need Bea's approval.

### `src/features/feed/*` (modified)

- **`rows.ts:17-39`** (`buildFeedRows`): the place for new row kinds (session start, "X e Y estão sussurrando (3)"). Pure, with `now` passed in. Edit events must not become rows.
- **`FeedItem.tsx:11-20`** and **`MessageItem.tsx:73-126`** are `switch`es with no `default`. Add each new event type by hand; do not rely on the compiler to point out a missing one.
- **`SystemLine.tsx:3-7`** picks the icon with a ternary on two kinds. With five more kinds, use a `Record<SystemLineKind, LucideIcon>`.
- **`MessageItem.tsx:15`** (`BODY`) has the safe text classes: `whitespace-pre-wrap wrap-anywhere`, always a text node. Reuse them in the Conversa and in D6.
- **`EmptyFeed.tsx`**: same structure, new texts and a second button.

**`FeedList.tsx`** is the base for both lists:
- "Follow or show the button" is decided during render from `lastSeq` (52-56). With edits, `lastSeq` must be the last **visible row**, or an edit counts as a new message.
- The own-message rule is at line 54.
- Loading older pages needs a scroll anchor: none exists. The `useLayoutEffect` at 60-66 runs on `lastSeq`, so a prepend does not trigger it.
- Extract the scroll logic into a hook and use it in the feed and in the Conversa, rather than copying 70 lines.

### `src/features/conversation/*` (new)

**Analogs:** `FeedList.tsx` (list), `MessageItem.tsx` (header, body), `Composer.tsx` (composer). `MessageTime` and `DayDivider` are reused as they are.

### `src/features/composer/Composer.tsx` (modified; base for the Conversa composer and `EditBox`)

**Send with retry**, lines 69-91:
```typescript
async function send() {
	if (!canSend) return;
	const clientCmdId = pendingCmdId.current ?? newClientCmdId(fillRandom);
	pendingCmdId.current = clientCmdId;
	setSendState("sending");
	try {
		const { event } = await postMessage(tableId, { type, text, clientCmdId });
		dispatch(eventsReceived({ tableId, events: [event] }));
		pendingCmdId.current = null;
		setText("");
		setSendState("idle");
		box.current?.focus();
	} catch {
		setSendState("failed");
	}
}

function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
	if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
	event.preventDefault();
	void send();
}
```
- `startNewText()` (64-67) drops the pending id when the text or type changes. **Changing the recipients must call it too**: otherwise a retry with the same id returns the stored event, sent to the old recipients.
- Connection state comes from `useConnectionView()` (33, 51-57). Counter block: 173-185. Failure block: 188-203.
- The `catch` treats every error alike. `no_open_chapter` and `chapter_closed` need their own answer, through the `ApiError` code.

### `src/features/chapters/{OpenChapterDialog,ChapterTitleDialog}.tsx` (new, D4 and D5)

**Analog:** `src/features/identity/NameDialog.tsx`. The body is a separate component that mounts only while open, so state starts clean (29-38). Submit, lines 60-68:
```typescript
setPending(true);
try {
	await dispatch(renameDevice(value)).unwrap();
	onClose();
} catch {
	setSaveError(s.saveError);
} finally {
	setPending(false);
}
```
Keep one `clientCmdId` per opening of D4 (a `useRef`), so "try again" never opens two sessions.

### `src/features/recovery/RecoveryDialog.tsx` (new, D3)

**Analog:** `src/features/invite/InviteDialog.tsx`, nearly one to one:
- Load with an `active` flag and retry: 64-86. Never offer "Gerar código" after a failed load (WR-54, 57-62).
- Generate and cancel: 92-127. Code block and copy fallback: 246-284.
- `CopyButton` and `inviteLink` (`invite/link.ts`) are reused.
- `ConfirmInviteAction` is generic in all but name: reuse it for "Cancelar código".

### `src/features/edit/VersionsDialog.tsx` (new, D6)

**Analog:** the load and error part of `InviteDialog.tsx:64-86, 144-155`. `DialogContent` already has `showCloseButton` (`dialog.tsx:52`): pass `false` and draw the single `X` from the UI-SPEC.

### `src/features/table/TableMenu.tsx` (new, M1)

**Analogs:** the icon button with Tooltip from `TableScreen.tsx:33-75` and the confirmation from `ConfirmInviteAction.tsx`. `ConfirmInviteAction` opens through its own trigger (line 38). A menu item unmounts when the menu closes, so "Encerrar Sessão {n}" needs a **controlled** `AlertDialog` (`open` / `onOpenChange`) rendered outside the menu. `InviteDialog` is already controlled (`TableScreen.tsx:173-180`).

### `src/features/whisper/RecipientPicker.tsx` (new)

Partial analog. The list and order come from a pure function like `groupSeats` (`participants/order.ts:21-41`: GM first, then `localeCompare` with `"pt-BR"`). The label ("Para: Marina +2") is also a pure, tested function. The popover itself follows the shadcn copy.

### `src/features/participants/ParticipantRow.tsx` (modified)

The `<li>` is a 44px flex row (17-21); the options button is its last child, only for the GM and only on player rows.

### `src/routes/TableScreen.tsx` (modified)

- Header: 138-171. "Convidar" (163-170) leaves; `TableMenu` takes its place. `TooltipProvider` wraps only the header (137-172).
- Body: 195-241. The `aside` (236-240) and the `Sheet` (181-191) become the two-tab column, 320px instead of 280px.
- `main` (197-224) decides which state shows; "seat moved" enters in this chain, and `ConnectionBanner` (193) stays hidden with it (`tableShown`, 126).
- Opening from the start (129-133) goes to `/mesas` with `state: { notice: "lastTableGone" }`. The moved notice uses the same mechanism; `TablesScreen.tsx:20-27` reads it.

### `src/routes/JoinScreen.tsx` (modified)

- The preview is at 118-130 (late answers ignored through `previewFor`) and rendered at 245-280.
- `REFUSAL` (56-60) maps status to error code: add a second map for recovery.
- `nameFieldShown` (109) must be false with a recovery code, and `handleSubmit` (167-203) passes the seat name from the preview to `ensureDevice` (186). `ensureDevice` **renames an existing device** when the text differs (`identitySlice.ts:65-72`), so pass the seat name only when the device has no identity.
- The submit must wait for a loaded preview when the kind is unknown, or a fast click joins without a name.

### `src/strings.ts` (modified)

All visible text, keys in English, small functions for interpolation; sentences with a bold name are split (lines 76-79). `errorText` (218-235) is a `Record<ErrorCode, ...>`. `strings.test.ts:10-15` checks every code for English words.

### `src/index.css` (modified)

Line 42: `--feed-action: #e29ed6;` becomes `#c7a3e0`. `--whisper-border: #6b6b6b` goes in `:root` (9-44) **and** as `--color-whisper-border: var(--whisper-border);` in `@theme inline` (55-92), or the class does not exist.

### `src/lib/format.ts` (modified)

Existing `formatTime`, `formatDayMonth`, `formatFullDateTime`, `dayLabel`. Add the session date range and an `Intl.ListFormat("pt-BR", { type: "conjunction" })` helper here, created once at module level like lines 8-15.

### Desktop tests

| Test | Analog | What to copy |
|------|--------|--------------|
| `socket.test.ts`, `sync.test.ts` | `services/socket.test.ts:15-60` | `FakeSocket` with `vi.hoisted`, mocked `partysocket/ws`, deferred answers (82-94). The fake ignores the URL provider and takes no close code: extend it for `seat_moved` |
| Slices | `store/tableSlice.test.ts:29-47` | `event()`, `snapshotOf()`, `reduce(...actions)` |
| Lists | `features/feed/FeedList.test.tsx:40-70` | Fake layout (`scrollHeight`, `scrollTop`) |
| Dialogs | `features/invite/InviteDialog.test.tsx:12-57` | Partial mock of `@/services/api`, `userEvent.setup()` |
| Screens | `routes/TableScreen.test.tsx:13-60` | Mocked `connectTable`, fake `fetch`, memory router |

**Fixtures that change with the event, seat or snapshot shape** (13 files with typed or parsed literals): `Composer`, `ConnectionBanner`, `FeedItem`, `FeedList`, `MessageItem`, `rows`, `ParticipantsPanel`, `TableScreen`, `socket`, `tableSlice` (desktop), `events`, `protocol` (core) and `join` (server). Do this in the same plan as the schema change, or typecheck stays red between plans. A shared `apps/desktop/src/test/fixtures.ts` avoids repeating it in Phase 3.

### `scripts/smoke.mjs` and `scripts/skeleton-check.mjs` (modified)

- `smoke.mjs`: helpers `expectStatus`, `connect` and `hasEvent` stay. Open "Sessão 1" before the first narration; the post bodies gain `channel` and `to`. A whisper step with a third device gives the leak check on the deployed server.
- `skeleton-check.mjs` looks for the text `"table.created"` in the snapshot: it still passes if the Conversa window carries that event.

---

## Shared Patterns

### Result instead of exceptions
**Source:** `packages/core/src/result.ts:4-12`, `apps/server/src/http/errors.ts:7-18`
**Apply to:** every Durable Object method and route
```typescript
export type Result<T> = { ok: true; value: T } | { ok: false; error: ErrorCode };
```
RPC methods return `ok(...)` or `fail("code")`; routes answer with `respond` or `errorResponse`. No message text ever goes to the client.

### Device authentication
**Source:** `apps/server/src/index.ts:19-22`, `apps/server/src/http/auth.ts:7-18`
**Apply to:** all new routes (automatic). The device id comes only from `c.var.device`, never from the body.

### Permission in two layers
**Source:** `packages/core/src/seats.ts:27`, `TableRoom.ts:583-592`
**Apply to:** chapter, recovery and edit commands. The room decides with `can`; the UI uses the same `can` only to show or hide (`TableScreen.tsx:113`).

### A made-up id writes nothing (CR-01)
**Source:** `TableRoom.ts:106-118, 568-573`; vault note `Codigo/Durable Objects - id inventado cria storage se o construtor migra`
**Apply to:** every new `TableRoom` method: start with `if (!this.hasSchema) return fail("table_not_found")` or `this.meta()`.

### Validation twice
**Source:** `tables.ts:116-119` (edge) and `TableRoom.ts:300` (room)
**Apply to:** every command with a body, with the same `.strict()` schema from core.

### Idempotent commands
**Source:** `packages/core/src/ids.ts:31`, `TableRoom.ts:309-316`, `Composer.tsx:71-72`
**Apply to:** post, whisper, OOC, edit, open chapter, "Pedir a próxima sessão".

### Visible text and user text
**Source:** `eslint.config.js` (`appTextGuard`), `MessageItem.tsx:15`
**Apply to:** every `.tsx` outside `components/ui`. Text from `strings.ts`, no `style`, no `dangerouslySetInnerHTML`. Names go in `<bdi>` (new in this phase, IN-01).

### Comments
Existing files explain the reason and cite the decision (`D-18`, `CR-51`). Keep citing the Phase 2 ids (D-25, D-27...) at the rule they justify. Phase 1 used the same numbers for other decisions, so write "Phase 2 D-16" where it could be confused.

## No Analog Found

| File | Role | Data Flow | Reason | Use instead |
|------|------|-----------|--------|-------------|
| `features/chapters/ChapterRail.tsx` (hover list) | component | event-driven | No hover, timer or popover component in the repo | UI-SPEC "Trilho e lista de sessões" (Radix `Popover`, non-modal, two timers, transparent layer at `z-[29]`). Vault `Utils/vue/clickOutside.js` is Vue and does not consume the click: not useful |
| Pagination on scroll with a reading anchor | component | streaming | The feed has always loaded whole | UI-SPEC "Paginação"; save `scrollHeight` before the prepend and correct it in `useLayoutEffect`. Vault pagination utils are by page number: not useful |
| `apps/server/test/migration.test.ts` | test | batch | No migration has been tested with old data | Sequence proposed above |
| `features/whisper/RecipientPicker.tsx` (popover with checkboxes) | component | event-driven | No multiple choice control yet | UI-SPEC "Para:" + shadcn `popover` and `checkbox` |

## Metadata

**Analog search scope:** `packages/core`, `apps/server`, `apps/desktop/src`, `scripts`, `.github/workflows`, `eslint.config.js`; vault `Work/Utils/_index.md` and `Work/Codigo`
**Files read:** about 75
**Not run:** no test, typecheck or build was executed for this map; statements about what breaks come from reading the code
**Pattern extraction date:** 2026-12-19
