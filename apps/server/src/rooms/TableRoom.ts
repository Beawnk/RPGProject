import { DurableObject } from "cloudflare:workers";
import {
	INVITE_TTL_MS,
	WS_TICKET_TTL_MS,
	actionForMessageType,
	can,
	nextChapterNumber,
	openChapterOf,
	openChapterSchema,
	computePresence,
	fail,
	nextSweepAt,
	postMessageSchema,
	randomBase64Url,
	inviteStatus,
	ok,
	type ActiveInvite,
	type Chapter,
	type ChapterList,
	type ErrorCode,
	type EventType,
	type InviteRecord,
	type InvitePreview,
	type InviteState,
	type InviteStatus,
	type Result,
	type Role,
	type Seat,
	type SeatKind,
	type SeatAction,
	type ServerMessage,
	type SocketInfo,
	type Snapshot,
	type TableEvent,
} from "@rpg/core";
import { TABLE_ROOM_MIGRATIONS, runMigrations } from "./migrations";

export type InitTableInput = {
	tableId: string;
	name: string;
	gmDeviceId: string;
	gmDisplayName: string;
	now: number;
};

type SeatRow = {
	id: string;
	device_id: string;
	role: string;
	kind: string;
	display_name: string;
	joined_at: number;
};
type EventRow = {
	seq: number;
	type: string;
	seat_id: string;
	body: string;
	created_at: number;
	chapter_number: number | null;
};
type ChapterRow = {
	number: number;
	title: string | null;
	opened_at: number;
	closed_at: number | null;
};
type TableMetaRow = { id: string; name: string; created_at: number };
type InviteRow = {
	code: string;
	created_at: number;
	expires_at: number;
	revoked_at: number | null;
};

export type JoinOutcome = { alreadyMember: boolean; tableName: string; role: Role };

/** What a hibernatable socket carries (survives hibernation; max 16 KiB). */
export type SocketAttachment = { seatId: string; connectedAt: number };

const EVENT_COLUMNS = "seq, type, seat_id, body, created_at, chapter_number";

/** Why a join is refused, per invite status (the "ok" entry is never used). */
const JOIN_ERROR: Record<InviteStatus, ErrorCode> = {
	ok: "internal",
	expired: "invite_expired",
	revoked: "invite_revoked",
	full: "table_full",
};

const toInviteRecord = (row: InviteRow): InviteRecord => ({
	code: row.code,
	createdAt: row.created_at,
	expiresAt: row.expires_at,
	revokedAt: row.revoked_at,
});

const toSeat = (row: SeatRow): Seat => ({
	id: row.id,
	role: row.role as Role,
	kind: row.kind as SeatKind,
	displayName: row.display_name,
	joinedAt: row.joined_at,
});

const toEvent = (row: EventRow): TableEvent => ({
	seq: row.seq,
	type: row.type as EventType,
	seatId: row.seat_id,
	body: row.body,
	createdAt: row.created_at,
	chapterNumber: row.chapter_number,
});

const toChapter = (row: ChapterRow): Chapter => ({
	number: row.number,
	title: row.title,
	openedAt: row.opened_at,
	closedAt: row.closed_at,
});

/** What openChapter answers: the chapter opened (the same one on a retry) and the whole list. */
export type OpenedChapterOutcome = { number: number; chapters: ChapterList };

/**
 * One object per table (getByName(tableId)). All table rules run here, single-threaded,
 * over the table's own SQLite. Events store the seat id, never the display name.
 */
export class TableRoom extends DurableObject<Env> {
	private readonly sql: SqlStorage;
	/**
	 * CR-01: true once this object holds the table schema. Only init() (the authenticated create
	 * path) creates it, so a request for an id that was never a table writes nothing: every
	 * other method answers table_not_found (or ticket_invalid) without touching storage.
	 */
	private hasSchema = false;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		void ctx.blockConcurrencyWhile(async () => {
			// Read-only check: an object that never ran init() has no tables at all.
			this.hasSchema =
				this.sql
					.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '_meta'")
					.toArray().length > 0;
			if (this.hasSchema) runMigrations(ctx.storage, TABLE_ROOM_MIGRATIONS);
		});
		// Pitfall 11: the client's heartbeat is answered without waking the object; the time of
		// each socket's last ping is read back in refreshPresence.
		ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
	}

	/**
	 * Creates the table with its creator as the GM seat (D-23). Idempotent: a second call is a
	 * no-op that returns the stored name.
	 */
	init(input: InitTableInput): Result<{ created: boolean; name: string }> {
		if (!this.hasSchema) {
			runMigrations(this.ctx.storage, TABLE_ROOM_MIGRATIONS);
			this.hasSchema = true;
		}
		return this.ctx.storage.transactionSync(() => {
			// WR-04: a retried create keeps the first name and reports it, so "my tables" matches.
			const existing = this.sql
				.exec<{ name: string }>("SELECT name FROM table_meta LIMIT 1")
				.toArray()[0];
			if (existing) return ok({ created: false, name: existing.name });

			const seatId = crypto.randomUUID();
			this.sql.exec(
				"INSERT INTO table_meta (id, name, created_at) VALUES (?, ?, ?)",
				input.tableId,
				input.name,
				input.now,
			);
			this.sql.exec(
				"INSERT INTO seats (id, device_id, role, kind, display_name, joined_at) VALUES (?, ?, 'gm', 'human', ?, ?)",
				seatId,
				input.gmDeviceId,
				input.gmDisplayName,
				input.now,
			);
			this.sql.exec(
				"INSERT INTO events (type, seat_id, body, created_at) VALUES ('table.created', ?, '', ?)",
				seatId,
				input.now,
			);
			return ok({ created: true, name: input.name });
		});
	}

	/** D1: the active invite (if any), when the last one expired and how many players sit here. */
	getInvite(deviceId: string, now: number): Result<InviteState> {
		const allowed = this.checkSeatAction(deviceId, "invite:manage");
		if (!allowed.ok) return allowed;

		const latest = this.sql
			.exec<InviteRow>(
				"SELECT code, created_at, expires_at, revoked_at FROM invites ORDER BY created_at DESC, rowid DESC LIMIT 1",
			)
			.toArray()[0];
		const record = latest ? toInviteRecord(latest) : null;
		const active = record && record.revokedAt === null && now < record.expiresAt;
		const expired = record && record.revokedAt === null && now >= record.expiresAt;

		return ok({
			invite: active
				? { code: record.code, createdAt: record.createdAt, expiresAt: record.expiresAt }
				: null,
			lastExpiredAt: expired ? record.expiresAt : null,
			playerCount: this.playerCount(),
		});
	}

	/** WR-02: read-only check that the device may manage invites (the route asks before allocating). */
	canManageInvites(deviceId: string): Result<{ role: Role }> {
		return this.checkSeatAction(deviceId, "invite:manage");
	}

	/**
	 * D-18, D-19: revokes the active invite (if any) and stores the new code, valid for
	 * INVITE_TTL_MS. Check and writes in one synchronous transaction (Pitfall 3).
	 */
	setInvite(deviceId: string, code: string, now: number): Result<ActiveInvite> {
		if (!this.hasSchema) return fail("table_not_found");
		return this.ctx.storage.transactionSync(() => {
			const allowed = this.checkSeatAction(deviceId, "invite:manage");
			if (!allowed.ok) return allowed;

			const expiresAt = now + INVITE_TTL_MS;
			this.sql.exec(
				"UPDATE invites SET revoked_at = ? WHERE revoked_at IS NULL AND expires_at > ?",
				now,
				now,
			);
			this.sql.exec(
				"INSERT INTO invites (code, created_at, expires_at, revoked_at) VALUES (?, ?, ?, NULL)",
				code,
				now,
				expiresAt,
			);
			return ok({ code, createdAt: now, expiresAt });
		});
	}

	/**
	 * D-18: the GM cancels the active invite. Its code then answers invite_revoked; seats already
	 * taken are untouched. Revoking with nothing active is not an error (revoked: false).
	 */
	revokeInvite(deviceId: string, now: number): Result<{ revoked: boolean }> {
		if (!this.hasSchema) return fail("table_not_found");
		return this.ctx.storage.transactionSync((): Result<{ revoked: boolean }> => {
			const allowed = this.checkSeatAction(deviceId, "invite:manage");
			if (!allowed.ok) return allowed;

			const cursor = this.sql.exec(
				"UPDATE invites SET revoked_at = ? WHERE revoked_at IS NULL AND expires_at > ?",
				now,
				now,
			);
			return ok({ revoked: cursor.rowsWritten > 0 });
		});
	}

	/**
	 * ACCS-03, D-16, D-22: seats the device as a player. A device that already has a seat gets
	 * alreadyMember (no second event). Capacity check and insert happen in one synchronous
	 * transaction, so two concurrent joins can never both take the last seat (T-04-04).
	 */
	join(deviceId: string, displayName: string, code: string, now: number): Result<JoinOutcome> {
		if (!this.hasSchema) return fail("table_not_found");
		let joinedEvent: TableEvent | null = null;
		const result = this.ctx.storage.transactionSync((): Result<JoinOutcome> => {
			const meta = this.meta();
			if (!meta) return fail("table_not_found");

			const existing = this.sql
				.exec<{ role: string }>("SELECT role FROM seats WHERE device_id = ?", deviceId)
				.toArray()[0];
			if (existing) {
				return ok({ alreadyMember: true, tableName: meta.name, role: existing.role as Role });
			}

			const row = this.sql
				.exec<InviteRow>(
					"SELECT code, created_at, expires_at, revoked_at FROM invites WHERE code = ?",
					code,
				)
				.toArray()[0];
			if (!row) return fail("invite_not_found");

			const status = inviteStatus(toInviteRecord(row), now, this.playerCount());
			if (status !== "ok") return fail(JOIN_ERROR[status]);

			const seatId = crypto.randomUUID();
			this.sql.exec(
				"INSERT INTO seats (id, device_id, role, kind, display_name, joined_at) VALUES (?, ?, 'player', 'human', ?, ?)",
				seatId,
				deviceId,
				displayName,
				now,
			);
			const eventRow = this.sql
				.exec<EventRow>(
					`INSERT INTO events (type, seat_id, body, created_at) VALUES ('member.joined', ?, '', ?) RETURNING ${EVENT_COLUMNS}`,
					seatId,
					now,
				)
				.one();
			joinedEvent = toEvent(eventRow);
			return ok({ alreadyMember: false, tableName: meta.name, role: "player" });
		});

		// After the commit: everyone already at the table sees the new seat and the system line.
		if (joinedEvent) {
			this.broadcast({ v: 1, type: "events", events: [joinedEvent] });
			this.broadcast({ v: 1, type: "seats", seats: this.seats() });
		}
		return result;
	}

	/**
	 * FEED-01, FEED-02 (D-08, D-09, D-12): stores one feed message. The seat comes from the
	 * authenticated device, the role check uses core `can` (T-06-01), and a repeated clientCmdId
	 * returns the stored event instead of writing a second row (T-06-07). The insert happens
	 * before the broadcast, so nobody sees a message the table does not have.
	 */
	postMessage(deviceId: string, raw: unknown, now: number): Result<TableEvent> {
		const parsed = postMessageSchema.safeParse(raw);
		if (!parsed.success) return fail("invalid_input");
		const { type, text, clientCmdId } = parsed.data;

		if (!this.meta()) return fail("table_not_found");
		const seat = this.memberOf(deviceId);
		if (!seat.ok) return seat;
		if (!can(seat.value, actionForMessageType(type))) return fail("forbidden");

		// Idempotency comes before the chapter check, so a retry that arrives after the session
		// closed still gets the stored event back.
		const existing = this.eventByCommand(seat.value.id, clientCmdId);
		if (existing) return existing.type === type ? ok(toEvent(existing)) : fail("invalid_input");

		// Phase 2 D-15: story messages only while a chapter is open.
		const open = openChapterOf(this.chapterRows());
		if (!open) return fail("no_open_chapter");

		const row = this.sql
			.exec<EventRow>(
				`INSERT INTO events (type, seat_id, body, audience, client_cmd_id, created_at, chapter_number) VALUES (?, ?, ?, 'table', ?, ?, ?) RETURNING ${EVENT_COLUMNS}`,
				type,
				seat.value.id,
				text,
				clientCmdId,
				now,
				open.number,
			)
			.one();
		const event = toEvent(row);
		this.broadcast({ v: 1, type: "events", events: [event] });
		return ok(event);
	}

	/**
	 * FEED-06, Phase 2 D-14 to D-16, D-19: the GM opens the next chapter. Authorized by core
	 * `can(seat, "chapter:manage")` inside the transaction (any gm seat, human or AI, no screen
	 * involved). In one transaction: close the open chapter (chapter.closed), insert number max+1
	 * (chapter.opened, carrying the clientCmdId) and bump the chapter revision. A repeated
	 * clientCmdId returns the chapter it opened and writes nothing. After the commit the room
	 * pushes `chapters` first and the events second (a client learns a chapter exists before its
	 * first event). Nothing here runs on a timer: only this command changes a chapter.
	 */
	openChapter(deviceId: string, raw: unknown, now: number): Result<OpenedChapterOutcome> {
		const parsed = openChapterSchema.safeParse(raw);
		if (!parsed.success) return fail("invalid_input");
		const { title, clientCmdId } = parsed.data;
		// CR-01: an id that was never a table writes nothing.
		if (!this.hasSchema) return fail("table_not_found");

		const written: TableEvent[] = [];
		const result = this.ctx.storage.transactionSync((): Result<OpenedChapterOutcome> => {
			const seat = this.checkSeatAction(deviceId, "chapter:manage");
			if (!seat.ok) return seat;

			const existing = this.eventByCommand(seat.value.id, clientCmdId);
			if (existing) {
				if (existing.type !== "chapter.opened" || existing.chapter_number === null) {
					return fail("invalid_input");
				}
				return ok({ number: existing.chapter_number, chapters: this.chapterList() });
			}

			const items = this.chapterRows();
			const open = openChapterOf(items);
			if (open) {
				this.sql.exec("UPDATE chapters SET closed_at = ? WHERE number = ?", now, open.number);
				written.push(
					toEvent(
						this.sql
							.exec<EventRow>(
								`INSERT INTO events (type, seat_id, body, audience, created_at, chapter_number) VALUES ('chapter.closed', ?, '', 'table', ?, ?) RETURNING ${EVENT_COLUMNS}`,
								seat.value.id,
								now,
								open.number,
							)
							.one(),
					),
				);
			}

			const number = nextChapterNumber(items);
			this.sql.exec(
				"INSERT INTO chapters (number, title, opened_at, closed_at) VALUES (?, ?, ?, NULL)",
				number,
				title,
				now,
			);
			written.push(
				toEvent(
					this.sql
						.exec<EventRow>(
							`INSERT INTO events (type, seat_id, body, audience, client_cmd_id, created_at, chapter_number) VALUES ('chapter.opened', ?, '', 'table', ?, ?, ?) RETURNING ${EVENT_COLUMNS}`,
							seat.value.id,
							clientCmdId,
							now,
							number,
						)
						.one(),
				),
			);
			this.bumpChaptersRevision();
			return ok({ number, chapters: this.chapterList() });
		});

		if (result.ok && written.length > 0) {
			this.broadcast({ v: 1, type: "chapters", chapters: result.value.chapters });
			this.broadcast({ v: 1, type: "events", events: written });
		}
		return result;
	}

	/**
	 * D-04: the device's seat takes its new name. Events store the seat id, so every message
	 * already sent shows the new name too; connected sockets get the updated seat list. A device
	 * without a seat here is not an error (renamed: false).
	 */
	renameSeat(deviceId: string, displayName: string): Result<{ renamed: boolean }> {
		if (!this.hasSchema) return ok({ renamed: false });
		const cursor = this.sql.exec(
			"UPDATE seats SET display_name = ? WHERE device_id = ?",
			displayName,
			deviceId,
		);
		const renamed = cursor.rowsWritten > 0;
		if (renamed) this.broadcast({ v: 1, type: "seats", seats: this.seats() });
		return ok({ renamed });
	}

	/**
	 * T-06-02: a one-time ticket (32 random bytes, WS_TICKET_TTL_MS) for opening this table's
	 * WebSocket. Browsers cannot send headers on a WebSocket, and the device token must never
	 * appear in a URL (T-06-03), so the socket URL carries this ticket instead.
	 */
	issueTicket(deviceId: string, now: number): Result<{ ticket: string }> {
		if (!this.meta()) return fail("table_not_found");
		const seat = this.memberOf(deviceId);
		if (!seat.ok) return seat;

		const ticket = randomBase64Url(32, (bytes) => crypto.getRandomValues(bytes));
		this.ctx.storage.transactionSync(() => {
			this.sql.exec("DELETE FROM ws_tickets WHERE expires_at <= ?", now);
			this.sql.exec(
				"INSERT INTO ws_tickets (ticket, seat_id, expires_at) VALUES (?, ?, ?)",
				ticket,
				seat.value.id,
				now + WS_TICKET_TTL_MS,
			);
		});
		return ok({ ticket });
	}

	/**
	 * FEED-07: the WebSocket upgrade forwarded by the Worker (RPC cannot carry an upgrade).
	 * Consumes the ticket in one transaction (single use), then accepts the socket with the
	 * Hibernation API so an idle connection costs nothing.
	 */
	async fetch(request: Request): Promise<Response> {
		const ticket = new URL(request.url).searchParams.get("t") ?? "";
		const now = Date.now();
		const refuse = () =>
			Response.json({ error: "ticket_invalid" } satisfies { error: ErrorCode }, { status: 401 });
		// CR-01: an id that was never a table has no tickets; answer without creating storage.
		if (!this.hasSchema) return refuse();
		const seatId = this.ctx.storage.transactionSync((): string | null => {
			const row = this.sql
				.exec<{ seat_id: string }>(
					"SELECT seat_id FROM ws_tickets WHERE ticket = ? AND expires_at > ?",
					ticket,
					now,
				)
				.toArray()[0];
			this.sql.exec("DELETE FROM ws_tickets WHERE ticket = ?", ticket);
			return row?.seat_id ?? null;
		});
		if (!seatId) return refuse();

		const pair = new WebSocketPair();
		const client = pair[0];
		const server = pair[1];
		this.ctx.acceptWebSocket(server, [seatId]);
		server.serializeAttachment({ seatId, connectedAt: now } satisfies SocketAttachment);
		const sweepAt = this.refreshPresence(now);
		// T-10-03: one alarm sweeps sockets that stopped pinging, timed to the moment the oldest
		// fresh socket would turn stale. An existing alarm is never later than this new socket's
		// stale moment, so it is kept.
		if (sweepAt !== null && (await this.ctx.storage.getAlarm()) === null) {
			await this.ctx.storage.setAlarm(sweepAt);
		}
		return new Response(null, { status: 101, webSocket: client });
	}

	/** Answers the peer's close frame (sockets accepted with the Hibernation API). */
	webSocketClose(ws: WebSocket, code: number, reason: string): void {
		try {
			ws.close(code, reason);
		} catch {
			// Already closed, or a code (1005/1006) that cannot be sent back: nothing to answer.
		}
		this.refreshPresence(Date.now(), ws);
	}

	webSocketError(ws: WebSocket): void {
		try {
			ws.close(1011, "error");
		} catch {
			// Already closed.
		}
		this.refreshPresence(Date.now(), ws);
	}

	/**
	 * T-10-03: closes the sockets that stopped pinging (a laptop that slept sends no close frame)
	 * and reschedules itself for the moment the oldest fresh socket would turn stale (nextSweepAt),
	 * so a silent socket is dropped about PRESENCE_STALE_MS after its last sign of life. No alarm
	 * when no open, fresh socket remains, so an empty table has none.
	 */
	async alarm(): Promise<void> {
		const sweepAt = this.refreshPresence(Date.now(), undefined, false);
		if (sweepAt !== null) {
			await this.ctx.storage.setAlarm(sweepAt);
		}
	}

	/**
	 * S2 preview for someone who only has the code (ACCS-02): the table name, the GM's display
	 * name, the invite status and its expiry. Nothing else is read into the answer.
	 */
	preview(code: string, now: number): Result<InvitePreview> {
		const meta = this.meta();
		if (!meta) return fail("table_not_found");
		const row = this.sql
			.exec<InviteRow>(
				"SELECT code, created_at, expires_at, revoked_at FROM invites WHERE code = ?",
				code,
			)
			.toArray()[0];
		if (!row) return fail("invite_not_found");
		const gm = this.sql
			.exec<{ display_name: string }>(
				"SELECT display_name FROM seats WHERE role = 'gm' ORDER BY joined_at LIMIT 1",
			)
			.toArray()[0];

		const invite = toInviteRecord(row);
		return ok({
			tableName: meta.name,
			gmName: gm?.display_name ?? "",
			status: inviteStatus(invite, now, this.playerCount()),
			expiresAt: invite.expiresAt,
		});
	}

	/**
	 * D-11: the whole feed, ordered by seq, for a device that has a seat at this table, plus the
	 * chapter list (FEED-06). Until plan 02-02 the story is still one list.
	 */
	snapshot(deviceId: string): Result<Snapshot> {
		const meta = this.meta();
		if (!meta) return fail("table_not_found");

		const mySeat = this.memberOf(deviceId);
		if (!mySeat.ok) return mySeat;

		const seats = this.seats();
		const events = this.sql
			.exec<EventRow>(`SELECT ${EVENT_COLUMNS} FROM events ORDER BY seq`)
			.toArray()
			.map(toEvent);

		return ok({
			table: { id: meta.id, name: meta.name, createdAt: meta.created_at },
			mySeatId: mySeat.value.id,
			seats,
			events,
			chapters: this.chapterList(),
		});
	}

	/**
	 * D-14/ACCS-07: presence is computed from the sockets themselves (attachments survive
	 * hibernation) and pushed to every socket of the table. Stale sockets are closed. Nothing
	 * here touches SQL, the event log or the logs (D-16, T-10-02): presence leaves no history.
	 * `leaving` is the socket being closed right now (its readyState may still read OPEN).
	 * `always` false (the alarm) broadcasts only when a stale socket was dropped.
	 * Returns when the sweep alarm should fire next (nextSweepAt), or null when none is needed.
	 */
	private refreshPresence(now: number, leaving?: WebSocket, always = true): number | null {
		const sockets = this.ctx.getWebSockets();
		const infos: SocketInfo[] = sockets.map((ws) => {
			const attachment = ws.deserializeAttachment() as SocketAttachment | null;
			return {
				seatId: attachment?.seatId ?? "",
				open: ws !== leaving && ws.readyState === WebSocket.OPEN && attachment !== null,
				lastPingAt: this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? null,
				connectedAt: attachment?.connectedAt ?? 0,
			};
		});
		const { online, stale } = computePresence(infos, now);
		for (const index of stale) {
			try {
				sockets[index]?.close(1001, "stale");
			} catch {
				// Already gone.
			}
		}
		if (always || stale.length > 0) {
			// Closed sockets are no longer OPEN, so broadcast skips them.
			this.broadcast({ v: 1, type: "presence", online });
		}
		return nextSweepAt(infos, now);
	}

	/**
	 * Sends a message to every open socket of this table (T-06-05: a room only holds its own
	 * sockets). One failing socket never stops the others.
	 */
	private broadcast(message: ServerMessage): void {
		const data = JSON.stringify(message);
		for (const ws of this.ctx.getWebSockets()) {
			if (ws.readyState !== WebSocket.OPEN) continue;
			try {
				ws.send(data);
			} catch {
				// The socket died between the check and the send; its close handler cleans up.
			}
		}
	}

	private seats(): Seat[] {
		return this.sql
			.exec<SeatRow>(
				"SELECT id, device_id, role, kind, display_name, joined_at FROM seats ORDER BY joined_at, id",
			)
			.toArray()
			.map(toSeat);
	}

	/**
	 * The one place that finds the seat of a device (not_member when there is none). Plan 02-13
	 * extends only this helper (seat moved to another device).
	 */
	private memberOf(deviceId: string): Result<{ id: string; role: Role }> {
		const row = this.sql
			.exec<{ id: string; role: string }>(
				"SELECT id, role FROM seats WHERE device_id = ?",
				deviceId,
			)
			.toArray()[0];
		return row ? ok({ id: row.id, role: row.role as Role }) : fail("not_member");
	}

	/** The event this seat already wrote with this clientCmdId, if any (idempotent commands). */
	private eventByCommand(seatId: string, clientCmdId: string): EventRow | undefined {
		return this.sql
			.exec<EventRow>(
				`SELECT ${EVENT_COLUMNS} FROM events WHERE seat_id = ? AND client_cmd_id = ?`,
				seatId,
				clientCmdId,
			)
			.toArray()[0];
	}

	private chapterRows(): Chapter[] {
		return this.sql
			.exec<ChapterRow>("SELECT number, title, opened_at, closed_at FROM chapters ORDER BY number")
			.toArray()
			.map(toChapter);
	}

	/**
	 * Phase 2 D-35 groundwork: the rows and the revision read in the same synchronous call, so a
	 * list always travels with the revision it belongs to.
	 */
	private chapterList(): ChapterList {
		const row = this.sql
			.exec<{ chapters_revision: number }>("SELECT chapters_revision FROM table_meta LIMIT 1")
			.toArray()[0];
		return { revision: row?.chapters_revision ?? 0, items: this.chapterRows() };
	}

	/** Called inside the transaction of every write that changes the chapter list (never a no-op). */
	private bumpChaptersRevision(): void {
		this.sql.exec("UPDATE table_meta SET chapters_revision = chapters_revision + 1");
	}

	/** The table row, or undefined for an object that is not a table (CR-01: no SQL then). */
	private meta(): TableMetaRow | undefined {
		if (!this.hasSchema) return undefined;
		return this.sql
			.exec<TableMetaRow>("SELECT id, name, created_at FROM table_meta LIMIT 1")
			.toArray()[0];
	}

	private playerCount(): number {
		const row = this.sql
			.exec<{ n: number }>("SELECT COUNT(*) AS n FROM seats WHERE role = 'player'")
			.toArray()[0];
		return row?.n ?? 0;
	}

	/**
	 * T-04-02, Phase 2 D-19: only a seat that core `can` allows for this action gets past this
	 * (invites and chapters are the GM's).
	 */
	private checkSeatAction(
		deviceId: string,
		action: SeatAction,
	): Result<{ id: string; role: Role }> {
		if (!this.meta()) return fail("table_not_found");
		const seat = this.memberOf(deviceId);
		if (!seat.ok) return seat;
		if (!can(seat.value, action)) return fail("forbidden");
		return seat;
	}
}
