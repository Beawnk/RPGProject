import { DurableObject } from "cloudflare:workers";
import {
	CATCH_UP_PAGE,
	FEED_PAGE_SIZE,
	INVITE_TTL_MS,
	MAX_VERSIONS,
	NOT_IN_PAGES,
	PROTOCOL_VERSION,
	RECOVERY_TTL_MS,
	SEAT_MOVED_CLOSE,
	UNREAD_CAP,
	WS_TICKET_TTL_MS,
	actionForBlock,
	can,
	canReopen,
	currentChapter,
	editMessageSchema,
	editRefusal,
	EDITABLE_TYPES,
	nextChapterNumber,
	openChapterOf,
	openChapterSchema,
	computePresence,
	fail,
	nextSweepAt,
	postMessageSchema,
	randomBase64Url,
	readCursorSchema,
	recoveryStatus,
	renameChapterSchema,
	inviteStatus,
	isSameEdit,
	isSameMessage,
	isTextBlock,
	mergeEvents,
	ok,
	quotedMessages,
	replaceTexts,
	replyAllowed,
	textsOf,
	validateRecipients,
	visibleTo,
	wireEvent,
	type ActiveInvite,
	type Audience,
	type Block,
	type CatchUpPage,
	type Channel,
	type Chapter,
	type ChapterList,
	type CodePreview,
	type ErrorCode,
	type EventType,
	type FeedPage,
	type InviteRecord,
	type InviteState,
	type InviteStatus,
	type PageQuery,
	type QuotedMessages,
	type ReadCursorResult,
	type RecoveryState,
	type RecoveryStatus,
	type Result,
	type Role,
	type Seat,
	type SeatKind,
	type SeatAction,
	type SeatList,
	type SeatStatus,
	type ServerMessage,
	type SocketInfo,
	type Snapshot,
	type StoredEvent,
	type TableEvent,
	type Versions,
	type Viewer,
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
	/** Null for an inactive seat (Phase 2 D-23). Never leaves the server. */
	device_id: string | null;
	role: string;
	kind: string;
	display_name: string;
	joined_at: number;
	status: string;
};
type EventRow = {
	seq: number;
	type: string;
	seat_id: string;
	/** JSON array of blocks (v5); null for a line of the system. */
	blocks: string | null;
	created_at: number;
	chapter_number: number | null;
	audience: string;
	recipients: string | null;
	target_seq: number | null;
	/** FEED-11: the message this one answers. Never leaves the room (StoredEvent, wireEvent). */
	reply_to_seq: number | null;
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

type RecoveryRow = {
	code: string;
	seat_id: string;
	created_at: number;
	expires_at: number;
	revoked_at: number | null;
	used_at: number | null;
	used_by_device_id: string | null;
	moved_from_device_id: string | null;
};

export type JoinOutcome = { alreadyMember: boolean; tableName: string; role: Role };

/**
 * What redeemCode answers, for an invite and for a recovery. `movedFromDeviceId` is the device that
 * lost the seat and must be marked in the Directory, or null when there is none. It is for the
 * route only: no HTTP answer, event or frame ever carries it (T-02-13-06).
 */
export type RedeemOutcome = JoinOutcome & { movedFromDeviceId: string | null };

/** What a hibernatable socket carries (survives hibernation; max 16 KiB). */
export type SocketAttachment = {
	seatId: string;
	connectedAt: number;
	/** The PROTOCOL_VERSION the socket was opened with. Missing in one older than version 3. */
	protocol: number;
};

const EVENT_COLUMNS =
	"seq, type, seat_id, blocks, created_at, chapter_number, audience, recipients, target_seq, reply_to_seq";

/** Rows readVisible scans per statement while it looks for visible ones. */
const READ_BATCH = 200;

/** A read of the event log. `where` is SQL written here, never client text; values go in `params`. */
type EventQuery = {
	where: string;
	params: (string | number)[];
	order: "ASC" | "DESC";
	/** Visible rows wanted; with `count: "scanned"`, rows looked at, visible or not. */
	limit: number;
	count?: "visible" | "scanned";
};

/** Why a join is refused, per invite status (the "ok" entry is never used). */
const JOIN_ERROR: Record<InviteStatus, ErrorCode> = {
	ok: "internal",
	expired: "invite_expired",
	revoked: "invite_revoked",
	full: "table_full",
};

/** Why a recovery code is refused, per status (the "ok" entry is never used). */
const RECOVERY_ERROR: Record<RecoveryStatus, ErrorCode> = {
	ok: "internal",
	expired: "recovery_expired",
	used: "recovery_used",
	revoked: "recovery_revoked",
};

const RECOVERY_COLUMNS =
	"code, seat_id, created_at, expires_at, revoked_at, used_at, used_by_device_id, moved_from_device_id";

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
	status: row.status as SeatStatus,
});

/** Anything but 'table' is a whisper, so an unexpected value hides the row instead of showing it. */
const toAudience = (row: EventRow): Audience =>
	row.audience === "table"
		? { kind: "table" }
		: { kind: "whisper", to: JSON.parse(row.recipients ?? "[]") as string[] };

/** A line of the system has `blocks: []`: one shape on the wire, with no optional field. */
const toEvent = (row: EventRow): StoredEvent => ({
	seq: row.seq,
	type: row.type as EventType,
	seatId: row.seat_id,
	blocks: row.blocks === null ? [] : (JSON.parse(row.blocks) as Block[]),
	createdAt: row.created_at,
	chapterNumber: row.chapter_number,
	audience: toAudience(row),
	targetSeq: row.target_seq,
	replyTo: row.reply_to_seq,
});

const toChapter = (row: ChapterRow): Chapter => ({
	number: row.number,
	title: row.title,
	openedAt: row.opened_at,
	closedAt: row.closed_at,
});

/** What openChapter answers: the chapter opened (the same one on a retry) and the whole list. */
export type OpenedChapterOutcome = { number: number; chapters: ChapterList };
/** What closing, reopening and renaming answer: the whole list, as it is now. */
export type ChaptersOutcome = { chapters: ChapterList };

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
			if (this.hasSchema) {
				runMigrations(ctx.storage, TABLE_ROOM_MIGRATIONS);
				this.closeOutdatedSockets();
			}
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
		let joinedEvent: StoredEvent | null = null;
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
			// Phase 2 D-22: a device that had lost its seat and joins again has one now.
			this.sql.exec("DELETE FROM seat_moves WHERE device_id = ?", deviceId);
			const eventRow = this.sql
				.exec<EventRow>(
					`INSERT INTO events (type, seat_id, body, created_at) VALUES ('member.joined', ?, '', ?) RETURNING ${EVENT_COLUMNS}`,
					seatId,
					now,
				)
				.one();
			joinedEvent = toEvent(eventRow);
			this.bumpSeatsRevision();
			return ok({ alreadyMember: false, tableName: meta.name, role: "player" });
		});

		// After the commit: everyone already at the table sees the new seat and the system line.
		if (joinedEvent) {
			this.fanOutEvents([joinedEvent]);
			this.broadcast({ v: PROTOCOL_VERSION, type: "seats", seats: this.seatList() });
		}
		return result;
	}

	/**
	 * ACCS-05, Phase 2 D-20: read-only check that the device may make a code for this seat (the route
	 * asks before allocating one). Who asks is checked before the target, so a player learns nothing
	 * about it. Only an active player seat gets a code: the GM seat never does (D-32).
	 */
	canRecoverSeat(deviceId: string, seatId: string): Result<{ seatId: string }> {
		const allowed = this.checkSeatAction(deviceId, "seat:recover");
		if (!allowed.ok) return allowed;
		const target = this.seatRow(seatId);
		if (!target || target.status !== "active") return fail("not_found");
		if (target.role !== "player") return fail("forbidden");
		return ok({ seatId });
	}

	/** D3: the active code of a seat, or none. A code that expired, was used or revoked is none. */
	recoveryState(deviceId: string, seatId: string, now: number): Result<RecoveryState> {
		const allowed = this.canRecoverSeat(deviceId, seatId);
		if (!allowed.ok) return allowed;
		const row = this.sql
			.exec<RecoveryRow>(
				`SELECT ${RECOVERY_COLUMNS} FROM recovery_codes WHERE seat_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`,
				seatId,
			)
			.toArray()[0];
		if (!row || this.recoveryStatusOf(row, now) !== "ok") return ok({ recovery: null });
		return ok({
			recovery: { code: row.code, createdAt: row.created_at, expiresAt: row.expires_at },
		});
	}

	/**
	 * Phase 2 D-21: stores the code of a seat, valid for RECOVERY_TTL_MS, and revokes the one it had
	 * (one active code per seat). Check and writes in one synchronous transaction, like setInvite.
	 */
	setRecovery(deviceId: string, seatId: string, code: string, now: number): Result<ActiveInvite> {
		if (!this.hasSchema) return fail("table_not_found");
		return this.ctx.storage.transactionSync(() => {
			const allowed = this.canRecoverSeat(deviceId, seatId);
			if (!allowed.ok) return allowed;

			this.revokeRecoveryCodes(seatId, now);
			const expiresAt = now + RECOVERY_TTL_MS;
			this.sql.exec(
				"INSERT INTO recovery_codes (code, seat_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
				code,
				seatId,
				now,
				expiresAt,
			);
			return ok({ code, createdAt: now, expiresAt });
		});
	}

	/** Phase 2 D-21: the GM cancels the active code of a seat. Nothing active is not an error. */
	revokeRecovery(deviceId: string, seatId: string, now: number): Result<{ revoked: boolean }> {
		if (!this.hasSchema) return fail("table_not_found");
		return this.ctx.storage.transactionSync((): Result<{ revoked: boolean }> => {
			const allowed = this.canRecoverSeat(deviceId, seatId);
			if (!allowed.ok) return allowed;
			return ok({ revoked: this.revokeRecoveryCodes(seatId, now) });
		});
	}

	/** Revokes the active code of a seat; one that was used or expired keeps its own story. */
	private revokeRecoveryCodes(seatId: string, now: number): boolean {
		const cursor = this.sql.exec(
			"UPDATE recovery_codes SET revoked_at = ? WHERE seat_id = ? AND revoked_at IS NULL AND used_at IS NULL AND expires_at > ?",
			now,
			seatId,
			now,
		);
		return cursor.rowsWritten > 0;
	}

	/**
	 * Phase 2 D-21: "Entrar com código" sends both kinds of code here. A recovery code gives its
	 * seat back; any other code is an invite and goes through `join`, unchanged.
	 */
	redeemCode(
		deviceId: string,
		displayName: string,
		code: string,
		now: number,
	): Result<RedeemOutcome> {
		const meta = this.meta();
		if (!meta) return fail("table_not_found");
		const row = this.recoveryRow(code);
		if (row) return this.recoverSeat(deviceId, displayName, row.code, meta.name, now);
		const joined = this.join(deviceId, displayName, code, now);
		return joined.ok ? ok({ ...joined.value, movedFromDeviceId: null }) : joined;
	}

	/**
	 * ACCS-05, Phase 2 D-22, D-23: moves the seat of the code to the caller's device. The code is a
	 * credential, so every check comes before the first write, all in one synchronous transaction,
	 * and the old device loses the seat in that same one: its tickets (which belong to the seat, not
	 * to the device) and right after the commit its sockets (T-02-13-02).
	 *
	 * The caller's own newer seat, if any, becomes inactive: its messages keep its name, and nobody
	 * sits there again. Read cursors stay where they are, each with its seat: the recovered seat goes
	 * on from what it had read, and never takes the other one's.
	 */
	private recoverSeat(
		deviceId: string,
		displayName: string,
		code: string,
		tableName: string,
		now: number,
	): Result<RedeemOutcome> {
		const done = (alreadyMember: boolean, movedFromDeviceId: string | null) =>
			ok<RedeemOutcome>({ alreadyMember, tableName, role: "player", movedFromDeviceId });
		let moved: { event: StoredEvent; seatId: string; replacedSeatId: string | null } | null = null;

		const result = this.ctx.storage.transactionSync((): Result<RedeemOutcome> => {
			const row = this.recoveryRow(code);
			if (!row) return fail("invite_not_found");
			const target = this.seatRow(row.seat_id);

			// A retry after a lost answer: the same success, and nothing is written. The old device is
			// named again only while it has no seat here, so one that joined again is left alone.
			if (this.isRedeemedBy(row, target, deviceId)) {
				const old = row.moved_from_device_id;
				return done(false, old !== null && !this.memberOf(old).ok ? old : null);
			}
			const status = this.recoveryStatusOf(row, now);
			if (status !== "ok") return fail(RECOVERY_ERROR[status]);
			// Whoever sits in this very seat has nothing to recover: the code stays good.
			if (target?.device_id === deviceId) return done(true, null);

			const mine = this.memberOf(deviceId);
			// T-02-13-05: the table never loses its GM to a code typed on the GM's own device.
			if (mine.ok && mine.value.role === "gm") return fail("forbidden");
			// Never happens: the code of a seat is revoked when the seat becomes inactive.
			if (!target || target.role !== "player" || target.status !== "active") {
				return fail("recovery_revoked");
			}

			const replacedSeatId = mine.ok ? mine.value.id : null;
			if (replacedSeatId !== null) {
				this.sql.exec(
					"UPDATE seats SET status = 'inactive', device_id = NULL WHERE id = ?",
					replacedSeatId,
				);
				this.revokeRecoveryCodes(replacedSeatId, now);
			}
			const oldDeviceId = target.device_id;
			this.sql.exec("DELETE FROM seat_moves WHERE device_id = ?", deviceId);
			if (oldDeviceId !== null) {
				this.sql.exec(
					"INSERT INTO seat_moves (device_id, seat_id, moved_at) VALUES (?, ?, ?) ON CONFLICT (device_id) DO UPDATE SET seat_id = excluded.seat_id, moved_at = excluded.moved_at",
					oldDeviceId,
					target.id,
					now,
				);
			}
			this.sql.exec(
				"UPDATE seats SET device_id = ?, display_name = ? WHERE id = ?",
				deviceId,
				displayName,
				target.id,
			);
			this.sql.exec(
				"UPDATE recovery_codes SET used_at = ?, used_by_device_id = ?, moved_from_device_id = ? WHERE code = ?",
				now,
				deviceId,
				oldDeviceId,
				code,
			);
			this.sql.exec(
				"DELETE FROM ws_tickets WHERE seat_id IN (?, ?)",
				target.id,
				replacedSeatId ?? target.id,
			);
			const event = toEvent(
				this.sql
					.exec<EventRow>(
						`INSERT INTO events (type, seat_id, body, created_at) VALUES ('seat.recovered', ?, '', ?) RETURNING ${EVENT_COLUMNS}`,
						target.id,
						now,
					)
					.one(),
			);
			this.bumpSeatsRevision();
			moved = { event, seatId: target.id, replacedSeatId };
			return done(false, oldDeviceId);
		});

		// After the commit, and the sockets first: from here on the old device is told nothing more.
		if (moved) this.announceMove(moved, now);
		return result;
	}

	/**
	 * What the table learns once a seat moved. The old device's sockets close with SEAT_MOVED_CLOSE;
	 * the ones of the replaced seat with 1012 ("service restart"), because that same device comes
	 * back as the recovered seat. Presence is computed again here: a socket whose computer is asleep
	 * never answers the close, and would leave the seat online.
	 */
	private announceMove(
		moved: { event: StoredEvent; seatId: string; replacedSeatId: string | null },
		now: number,
	): void {
		this.closeSeatSockets(moved.seatId, SEAT_MOVED_CLOSE, "seat moved");
		if (moved.replacedSeatId !== null) {
			this.closeSeatSockets(moved.replacedSeatId, 1012, "seat replaced");
		}
		this.broadcast({ v: PROTOCOL_VERSION, type: "seats", seats: this.seatList() });
		this.fanOutEvents([moved.event]);
		this.refreshPresence(now);
	}

	private closeSeatSockets(seatId: string, code: number, reason: string): void {
		this.closeSockets(this.ctx.getWebSockets(seatId), code, reason);
	}

	/**
	 * A hibernated socket outlives a deploy, and its page would drop every new frame in silence. So
	 * the first wake of a new version closes it with 1012 ("service restart"): the page then shows
	 * the lost connection, and fetch refuses its next attempts until somebody reloads it.
	 */
	private closeOutdatedSockets(): void {
		const outdated = this.ctx.getWebSockets().filter((ws) => {
			const attachment = ws.deserializeAttachment() as Partial<SocketAttachment> | null;
			return attachment?.protocol !== PROTOCOL_VERSION;
		});
		this.closeSockets(outdated, 1012, "new version");
	}

	private closeSockets(sockets: readonly WebSocket[], code: number, reason: string): void {
		for (const ws of sockets) {
			try {
				ws.close(code, reason);
			} catch {
				// Already closed.
			}
		}
	}

	/** True for the device that used this code and still sits in the seat it gave back. */
	private isRedeemedBy(row: RecoveryRow, seat: SeatRow | undefined, deviceId: string): boolean {
		return row.used_by_device_id === deviceId && seat?.device_id === deviceId;
	}

	private recoveryStatusOf(row: RecoveryRow, now: number): RecoveryStatus {
		return recoveryStatus(
			{ expiresAt: row.expires_at, revokedAt: row.revoked_at, usedAt: row.used_at },
			now,
		);
	}

	private recoveryRow(code: string): RecoveryRow | undefined {
		return this.sql
			.exec<RecoveryRow>(`SELECT ${RECOVERY_COLUMNS} FROM recovery_codes WHERE code = ?`, code)
			.toArray()[0];
	}

	private seatRow(seatId: string): SeatRow | undefined {
		return this.sql
			.exec<SeatRow>(
				"SELECT id, device_id, role, kind, display_name, joined_at, status FROM seats WHERE id = ?",
				seatId,
			)
			.toArray()[0];
	}

	/**
	 * FEED-01 to FEED-04, FEED-10 (D-08, D-09, D-12): stores one message, of the story or of the
	 * Conversa (no chapter, accepted with or without an open one), for the whole table or as a
	 * whisper. All its blocks are one row with one seq, so nobody's message ever lands inside it
	 * (Phase 2.1 D-01). A whisper stores the author and the chosen seats, never who can read it
	 * (Phase 2 D-25): that is computed by visibleTo on the way out. The seat comes from the
	 * authenticated device, the role check asks core `can` for every block (T-06-01,
	 * T-02.1-01-03), and a repeated clientCmdId returns the stored event instead of writing a second
	 * row (T-06-07). The insert happens before the broadcast, so nobody sees a message the table
	 * does not have.
	 *
	 * FEED-11: an answer stores the seq of its original and nothing else (Phase 2.1 D-11). The
	 * original is read as this seat reads it, and whatever keeps it from being answered gets the same
	 * reply_unavailable as a seq nobody used (T-02.1-06-01).
	 */
	postMessage(deviceId: string, raw: unknown, now: number): Result<TableEvent> {
		const parsed = postMessageSchema.safeParse(raw);
		if (!parsed.success) return fail("invalid_input");
		const { channel, blocks, to, replyTo, clientCmdId } = parsed.data;

		if (!this.meta()) return fail("table_not_found");
		const seat = this.memberOf(deviceId);
		if (!seat.ok) return seat;
		if (!blocks.every(({ type }) => can(seat.value, actionForBlock(type))))
			return fail("forbidden");

		// Idempotency comes before the chapter check, so a retry that arrives after the session
		// closed still gets the stored event back. The same id with other content is not a retry:
		// answering it with the stored event would hide that the new content was dropped (IN-03).
		const existing = this.eventByCommand(seat.value.id, clientCmdId);
		if (existing) {
			return isSameMessage(toEvent(existing), parsed.data)
				? this.readEvent(seat.value, existing.seq)
				: fail("invalid_input");
		}

		// T-02-04-03: the ids come from the client, so they count only if they are active seats here.
		const audience = validateRecipients(this.seats(), seat.value.id, to);
		if (!audience.ok) return audience;

		// Phase 2 D-15: story messages only while a chapter is open. D-08: the Conversa has none.
		let chapterNumber: number | null = null;
		if (channel === "story") {
			const open = openChapterOf(this.chapterRows());
			if (!open) return fail("no_open_chapter");
			chapterNumber = open.number;
		}

		if (replyTo !== null) {
			const original = this.readEvent(seat.value, replyTo);
			const allowed =
				original.ok &&
				replyAllowed({
					original: original.value,
					chapterNumber,
					seats: this.seats(),
					authorId: seat.value.id,
					to,
				});
			if (!allowed) return fail("reply_unavailable");
		}

		const row = this.sql
			.exec<EventRow>(
				`INSERT INTO events (type, seat_id, blocks, audience, recipients, client_cmd_id, created_at, chapter_number, reply_to_seq) VALUES ('message', ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${EVENT_COLUMNS}`,
				seat.value.id,
				JSON.stringify(blocks),
				audience.value.kind,
				audience.value.kind === "whisper" ? JSON.stringify(audience.value.to) : null,
				clientCmdId,
				now,
				chapterNumber,
				replyTo,
			)
			.one();
		this.fanOutEvents([toEvent(row)]);
		return this.readEvent(seat.value, row.seq);
	}

	/**
	 * FEED-05, Phase 2 D-09 to D-12: the author changes the texts of a message, with no deadline
	 * while its session is open (the Conversa is always open). The change is a new event and the
	 * original row stays as it was, so no edit is ever silent (T-02-10-04). Who reads it, its author
	 * and its chapter are copied from the original in the same statement, never taken from the
	 * client: the edit of a whisper reaches exactly who got the whisper (T-02-10-01). The types, the
	 * order and the number of blocks are the original's too (Phase 2.1 D-05): the client sends only
	 * texts, one for each text block. What the original answers is not copied: the edit changes texts,
	 * and applyEdits keeps the quote of the original.
	 *
	 * A message this seat cannot see answers like one that does not exist, so the command never
	 * confirms a hidden one (T-02-10-03). A repeated clientCmdId follows the rules of postMessage.
	 */
	editMessage(deviceId: string, seq: number, raw: unknown, now: number): Result<TableEvent> {
		const parsed = editMessageSchema.safeParse(raw);
		if (!parsed.success) return fail("invalid_input");
		const { texts, clientCmdId } = parsed.data;

		if (!this.meta()) return fail("table_not_found");
		const seat = this.memberOf(deviceId);
		if (!seat.ok) return seat;
		const original = this.readEvent(seat.value, seq);
		if (!original.ok) return fail("not_found");

		// Before the refusal, so a retry that arrives after the session closed gets its event back.
		const existing = this.eventByCommand(seat.value.id, clientCmdId);
		if (existing) {
			return isSameEdit(toEvent(existing), { targetSeq: seq, texts })
				? this.readEvent(seat.value, existing.seq)
				: fail("invalid_input");
		}

		const refusal = editRefusal({
			original: original.value,
			seatId: seat.value.id,
			chapters: this.chapterRows(),
		});
		if (refusal) return fail(refusal);
		const edited = replaceTexts(original.value.blocks, texts);
		if (!edited.ok) return edited;

		const row = this.sql
			.exec<EventRow>(
				`INSERT INTO events (type, seat_id, blocks, audience, recipients, client_cmd_id, created_at, chapter_number, target_seq)
				SELECT 'message.edited', seat_id, ?, audience, recipients, ?, ?, chapter_number, seq FROM events WHERE seq = ?
				RETURNING ${EVENT_COLUMNS}`,
				JSON.stringify(edited.value.filter(isTextBlock)),
				clientCmdId,
				now,
				seq,
			)
			.one();
		this.fanOutEvents([toEvent(row)]);
		return this.readEvent(seat.value, row.seq);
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

		const written: StoredEvent[] = [];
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
				written.push(this.appendChapterEvent("chapter.closed", seat.value.id, open.number, now));
			}

			const number = nextChapterNumber(items);
			this.sql.exec(
				"INSERT INTO chapters (number, title, opened_at, closed_at) VALUES (?, ?, ?, NULL)",
				number,
				title,
				now,
			);
			written.push(
				this.appendChapterEvent("chapter.opened", seat.value.id, number, now, clientCmdId),
			);
			this.bumpChaptersRevision();
			return ok({ number, chapters: this.chapterList() });
		});

		if (result.ok && written.length > 0) {
			this.broadcast({ v: PROTOCOL_VERSION, type: "chapters", chapters: result.value.chapters });
			this.fanOutEvents(written);
		}
		return result;
	}

	/**
	 * FEED-06, Phase 2 D-15, D-19: the GM closes a chapter; from here on postMessage refuses the
	 * story. Closing a closed one is a no-op.
	 */
	closeChapter(deviceId: string, number: number, now: number): Result<ChaptersOutcome> {
		return this.changeChapter(deviceId, number, (chapter, seatId) => {
			if (chapter.closedAt !== null) return ok(null);
			this.sql.exec("UPDATE chapters SET closed_at = ? WHERE number = ?", now, number);
			return ok([this.appendChapterEvent("chapter.closed", seatId, number, now)]);
		});
	}

	/**
	 * FEED-06, Phase 2 D-16, D-19: the GM reopens the last closed chapter while no other was opened
	 * after it (core canReopen). Its earlier chapter.closed stays in the log. Reopening the open one
	 * is a no-op.
	 */
	reopenChapter(deviceId: string, number: number, now: number): Result<ChaptersOutcome> {
		return this.changeChapter(deviceId, number, (chapter, seatId, items) => {
			if (chapter.closedAt === null) return ok(null);
			if (!canReopen(items, number)) return fail("chapter_not_reopenable");
			this.sql.exec("UPDATE chapters SET closed_at = NULL WHERE number = ?", number);
			return ok([this.appendChapterEvent("chapter.reopened", seatId, number, now)]);
		});
	}

	/**
	 * Phase 2 D-14, D-19, D-35: the GM changes the title of any chapter, open or closed. A title is
	 * a label, not something that happened: no event, only the row and the revision that orders the
	 * new list against late reads. The title it already has is a no-op.
	 */
	renameChapter(deviceId: string, number: number, raw: unknown): Result<ChaptersOutcome> {
		const parsed = renameChapterSchema.safeParse(raw);
		if (!parsed.success) return fail("invalid_input");
		const { title } = parsed.data;
		return this.changeChapter(deviceId, number, (chapter) => {
			if (chapter.title === title) return ok(null);
			this.sql.exec("UPDATE chapters SET title = ? WHERE number = ?", title, number);
			return ok([]);
		});
	}

	/**
	 * What closing, reopening and renaming share. In one transaction: member, permission, existence,
	 * then `change`, which runs its own checks before it writes and answers the events it wrote, or
	 * null when there was nothing to do (no event, no new revision). The pushes go out after the
	 * commit, `chapters` first, like in openChapter. No clientCmdId: asking twice leaves the same
	 * state.
	 */
	private changeChapter(
		deviceId: string,
		number: number,
		change: (chapter: Chapter, seatId: string, items: Chapter[]) => Result<StoredEvent[] | null>,
	): Result<ChaptersOutcome> {
		// CR-01: an id that was never a table writes nothing.
		if (!this.hasSchema) return fail("table_not_found");

		let written: StoredEvent[] | null = null;
		const result = this.ctx.storage.transactionSync((): Result<ChaptersOutcome> => {
			const seat = this.checkSeatAction(deviceId, "chapter:manage");
			if (!seat.ok) return seat;
			const items = this.chapterRows();
			const chapter = items.find((item) => item.number === number);
			if (!chapter) return fail("not_found");

			const changed = change(chapter, seat.value.id, items);
			if (!changed.ok) return changed;
			written = changed.value;
			if (written) this.bumpChaptersRevision();
			return ok({ chapters: this.chapterList() });
		});

		if (result.ok && written) {
			this.broadcast({ v: PROTOCOL_VERSION, type: "chapters", chapters: result.value.chapters });
			this.fanOutEvents(written);
		}
		return result;
	}

	/** Writes one line of a chapter's life (no text, for the whole table) and returns it. */
	private appendChapterEvent(
		type: "chapter.opened" | "chapter.closed" | "chapter.reopened",
		seatId: string,
		number: number,
		now: number,
		clientCmdId: string | null = null,
	): StoredEvent {
		return toEvent(
			this.sql
				.exec<EventRow>(
					`INSERT INTO events (type, seat_id, body, audience, client_cmd_id, created_at, chapter_number) VALUES (?, ?, '', 'table', ?, ?, ?) RETURNING ${EVENT_COLUMNS}`,
					type,
					seatId,
					clientCmdId,
					now,
					number,
				)
				.one(),
		);
	}

	/**
	 * D-04: the device's seat takes its new name. Events store the seat id, so every message
	 * already sent shows the new name too; connected sockets get the updated seat list, whose
	 * revision goes up in the same transaction. A device without a seat here is not an error
	 * (renamed: false).
	 */
	renameSeat(deviceId: string, displayName: string): Result<{ renamed: boolean }> {
		if (!this.hasSchema) return ok({ renamed: false });
		const renamed = this.ctx.storage.transactionSync((): boolean => {
			const cursor = this.sql.exec(
				"UPDATE seats SET display_name = ? WHERE device_id = ?",
				displayName,
				deviceId,
			);
			if (cursor.rowsWritten === 0) return false;
			this.bumpSeatsRevision();
			return true;
		});
		if (renamed) this.broadcast({ v: PROTOCOL_VERSION, type: "seats", seats: this.seatList() });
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
	 *
	 * The page declares its PROTOCOL_VERSION in `v`, and that is checked before anything else: a
	 * page of before would connect and understand no frame. It gets the answer of a wrong ticket, so
	 * the refusal does not tell whether the ticket is good or the table exists, and it writes nothing.
	 */
	async fetch(request: Request): Promise<Response> {
		const { searchParams } = new URL(request.url);
		const ticket = searchParams.get("t") ?? "";
		const now = Date.now();
		const refuse = () =>
			Response.json({ error: "ticket_invalid" } satisfies { error: ErrorCode }, { status: 401 });
		if (searchParams.get("v") !== String(PROTOCOL_VERSION)) return refuse();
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
		server.serializeAttachment({
			seatId,
			connectedAt: now,
			protocol: PROTOCOL_VERSION,
		} satisfies SocketAttachment);
		const sweepAt = this.refreshPresence(now);
		// T-10-03: one alarm sweeps sockets that stopped pinging, timed to the moment the oldest
		// fresh socket would turn stale. An existing alarm is never later than this new socket's
		// stale moment, so it is kept.
		if (sweepAt !== null && (await this.ctx.storage.getAlarm()) === null) {
			await this.ctx.storage.setAlarm(sweepAt);
		}
		return new Response(null, { status: 101, webSocket: client });
	}

	/**
	 * IN-03, Phase 2 D-28: commands go over HTTP, and the auto-response answers "ping" without
	 * calling this. Any other frame closes its socket, so a member cannot keep the room awake by
	 * sending them.
	 */
	webSocketMessage(ws: WebSocket): void {
		try {
			ws.close(1008, "commands go over HTTP");
		} catch {
			// Already closed.
		}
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
	 * name, the invite status and its expiry. For a recovery code (ACCS-05), the seat's name instead
	 * of the GM's. Nothing else is read into the answer.
	 *
	 * `deviceId` is who asks, when known (null otherwise). It only changes what is said about that
	 * same device: the seat it would lose (Phase 2 D-23), and "ok" for a code it has already used and
	 * whose seat it holds, because redeemCode answers that one with success too.
	 */
	preview(code: string, now: number, deviceId: string | null): Result<CodePreview> {
		const meta = this.meta();
		if (!meta) return fail("table_not_found");
		const recovery = this.recoveryRow(code);
		if (recovery) {
			const seat = this.seatRow(recovery.seat_id);
			const mine = deviceId === null ? null : this.memberOf(deviceId);
			const replaced =
				mine?.ok && mine.value.role === "player" && mine.value.id !== recovery.seat_id
					? this.seatRow(mine.value.id)
					: undefined;
			const redeemed = deviceId !== null && this.isRedeemedBy(recovery, seat, deviceId);
			return ok({
				kind: "recovery",
				tableName: meta.name,
				seatName: seat?.display_name ?? "",
				status: redeemed ? "ok" : this.recoveryStatusOf(recovery, now),
				expiresAt: recovery.expires_at,
				replacesSeatName: replaced?.display_name ?? null,
			});
		}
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
			kind: "invite",
			tableName: meta.name,
			gmName: gm?.display_name ?? "",
			status: inviteStatus(invite, now, this.playerCount()),
			expiresAt: invite.expiresAt,
		});
	}

	/**
	 * Phase 2 D-13, D-33: what a seat needs to open the table. The end of the current chapter and
	 * the end of the Conversa (FEED_PAGE_SIZE visible rows each, both through readVisible), the
	 * seat and chapter lists with their revisions, and headSeq. All read in this one synchronous
	 * call, so rows, lists and headSeq belong to the same instant.
	 */
	snapshot(deviceId: string): Result<Snapshot> {
		const meta = this.meta();
		if (!meta) return fail("table_not_found");

		const mySeat = this.memberOf(deviceId);
		if (!mySeat.ok) return mySeat;

		const viewer: Viewer = mySeat.value;
		const chapters = this.chapterList();
		const chapter = currentChapter(chapters.items);
		return ok({
			table: { id: meta.id, name: meta.name, createdAt: meta.created_at },
			mySeatId: viewer.id,
			seats: this.seatList(),
			chapters,
			headSeq: this.headSeq(),
			story:
				chapter === null
					? null
					: {
							chapterNumber: chapter.number,
							page: this.feedPage(viewer, "chapter_number = ?", [chapter.number]),
						},
			conversation: this.feedPage(viewer, "chapter_number IS NULL", []),
			...this.conversationRead(viewer),
		});
	}

	/**
	 * FEED-06, Phase 2 D-13: one window of any chapter, open or closed, for whoever sits at the
	 * table: its end, its beginning with `from: "start"`, or the page next to a row it already has
	 * (`before` or `after`). A closed chapter is as readable as it was when open, and its whispers
	 * go through the same filter.
	 */
	chapterPage(deviceId: string, number: number, query: PageQuery): Result<FeedPage> {
		if (!this.meta()) return fail("table_not_found");
		const seat = this.memberOf(deviceId);
		if (!seat.ok) return seat;
		if (!this.chapterRows().some((chapter) => chapter.number === number)) return fail("not_found");
		return ok(this.feedPage(seat.value, "chapter_number = ?", [number], query));
	}

	/**
	 * FEED-03, Phase 2 D-13: the Conversa right before a seq, whispers filtered like everything
	 * else. Its end comes with the snapshot. Rows of a chapter are never part of it (D-08).
	 */
	conversationPage(deviceId: string, { before }: { before: number }): Result<FeedPage> {
		if (!this.meta()) return fail("table_not_found");
		const seat = this.memberOf(deviceId);
		if (!seat.ok) return seat;
		return ok(this.feedPage(seat.value, "chapter_number IS NULL", [], { before }));
	}

	/**
	 * FEED-05, Phase 2 D-10: what a message said before each edit, for everybody who received it,
	 * with its session open or closed. The original decides who may ask, and it and its edits go
	 * through readVisible like any other read (T-02-11-01). A message this seat cannot see answers
	 * like one that does not exist, and so does whatever has no versions (a system line, an edit), so
	 * asking never confirms anything hidden (T-02-11-02). MAX_VERSIONS at most: the original and its
	 * newest edits (T-02-11-03). Each version is the whole message (Phase 2.1 D-05).
	 */
	versions(deviceId: string, seq: number): Result<Versions> {
		if (!this.meta()) return fail("table_not_found");
		const seat = this.memberOf(deviceId);
		if (!seat.ok) return seat;
		const read = this.readEvent(seat.value, seq);
		if (!read.ok || !EDITABLE_TYPES.includes(read.value.type)) return fail("not_found");
		const original = read.value;

		const { events: edits } = this.readVisible(seat.value, {
			where: "type = 'message.edited' AND target_seq = ?",
			params: [seq],
			order: "DESC",
			limit: MAX_VERSIONS - 1,
		});
		return ok({
			versions: [original, ...edits].flatMap(({ seq, blocks, createdAt }) => {
				const whole = replaceTexts(original.blocks, textsOf(blocks));
				return whole.ok ? [{ seq, blocks: whole.value, createdAt }] : [];
			}),
		});
	}

	/**
	 * FEED-08, Phase 2 D-27: what a seat missed after `after`. Looks at up to CATCH_UP_PAGE rows in
	 * order, visible or not, and answers the visible ones with the last seq it looked at, so the
	 * client's cursor passes over hidden events (D-04) without asking for them again. The lists
	 * and headSeq belong to the same instant as the rows (one synchronous call).
	 */
	catchUp(deviceId: string, after: number): Result<CatchUpPage> {
		if (!this.meta()) return fail("table_not_found");
		const mySeat = this.memberOf(deviceId);
		if (!mySeat.ok) return mySeat;

		const headSeq = this.headSeq();
		const { events, scannedThrough } = this.readVisible(mySeat.value, {
			where: "seq > ?",
			params: [after],
			order: "ASC",
			limit: CATCH_UP_PAGE,
			count: "scanned",
		});
		return ok({
			events,
			scannedThrough: scannedThrough ?? headSeq,
			headSeq,
			mySeatId: mySeat.value.id,
			seats: this.seatList(),
			chapters: this.chapterList(),
			...this.conversationRead(mySeat.value),
		});
	}

	/**
	 * FEED-03, Phase 2 D-29: this seat has read a channel up to `seq`. The cursor only moves forward,
	 * so a late request never brings unread messages back, and one above the end of the log is
	 * refused, because it would hide messages still to come (T-02-12-04). What somebody has read is
	 * theirs alone: nothing is broadcast, and only their own reads carry it (T-02-12-02).
	 */
	markRead(deviceId: string, raw: unknown): Result<ReadCursorResult> {
		const parsed = readCursorSchema.safeParse(raw);
		if (!parsed.success) return fail("invalid_input");
		const { channel, seq } = parsed.data;

		if (!this.meta()) return fail("table_not_found");
		const seat = this.memberOf(deviceId);
		if (!seat.ok) return seat;
		if (seq > this.headSeq()) return fail("invalid_input");

		const stored = this.readCursor(seat.value.id, channel);
		if (seq <= stored) return ok({ seq: stored });
		this.sql.exec(
			"INSERT INTO read_cursors (seat_id, channel, seq) VALUES (?, ?, ?) ON CONFLICT (seat_id, channel) DO UPDATE SET seq = excluded.seq",
			seat.value.id,
			channel,
			seq,
		);
		return ok({ seq });
	}

	/** The last seq a seat has read in a channel; 0 for a seat that never read it. */
	private readCursor(seatId: string, channel: Channel): number {
		const row = this.sql
			.exec<{ seq: number }>(
				"SELECT seq FROM read_cursors WHERE seat_id = ? AND channel = ?",
				seatId,
				channel,
			)
			.toArray()[0];
		return row?.seq ?? 0;
	}

	/** What the snapshot and the catch-up tell a seat about its own reading of the Conversa. */
	private conversationRead(viewer: Viewer) {
		const conversationCursor = this.readCursor(viewer.id, "conversation");
		return {
			conversationCursor,
			conversationUnread: this.conversationUnread(viewer, conversationCursor),
		};
	}

	/**
	 * How many messages of the Conversa above the cursor are news to this seat, UNREAD_CAP at most:
	 * the same rule as core countUnread. Counted over readVisible, so a whisper between others is
	 * not even a number to somebody who may not read it (T-02-12-01).
	 */
	private conversationUnread(viewer: Viewer, cursor: number): number {
		return this.readVisible(viewer, {
			where: "type = 'message' AND chapter_number IS NULL AND seat_id <> ? AND seq > ?",
			params: [viewer.id, cursor],
			order: "ASC",
			limit: UNREAD_CAP,
		}).events.length;
	}

	/** The newest seq of the table, visible to the reader or not (0 for an empty log). */
	private headSeq(): number {
		return this.sql.exec<{ head: number }>("SELECT IFNULL(MAX(seq), 0) AS head FROM events").one()
			.head;
	}

	/**
	 * FEED_PAGE_SIZE rows of one chapter, or of the Conversa, that the viewer may see: the last
	 * ones, the first ones with `from` "start", or the ones right before or after a seq. On the side
	 * the page grows to, `hasMore` comes from finding one more visible row (T-02-08-01). On the
	 * cursor's own side it is always true: that is where the reader came from, so it tells nothing.
	 * Edits are not rows here: flags and cursors come from the messages, and only then
	 * withLatestEdits adds what changed in them (FEED-05).
	 */
	private feedPage(
		viewer: Viewer,
		where: string,
		params: (string | number)[],
		{ before, after, from }: PageQuery = {},
	): FeedPage {
		const upwards = from === "start" || after !== undefined;
		const cursor = before ?? after;
		const next = cursor === undefined ? "" : ` AND seq ${upwards ? ">" : "<"} ?`;
		const { events, hasMore } = this.readVisible(viewer, {
			where: `${where} AND type NOT IN (${NOT_IN_PAGES.map(() => "?").join(", ")})${next}`,
			params: [...params, ...NOT_IN_PAGES, ...(cursor === undefined ? [] : [cursor])],
			order: upwards ? "ASC" : "DESC",
			limit: FEED_PAGE_SIZE,
		});
		return {
			events: this.withLatestEdits(viewer, events),
			hasMoreBefore: upwards ? after !== undefined : hasMore,
			hasMoreAfter: upwards ? hasMore : before !== undefined,
			beforeCursor: events[0]?.seq ?? null,
			afterCursor: events.at(-1)?.seq ?? null,
		};
	}

	/**
	 * FEED-05: the rows of a page plus the newest edit of each of its messages, even one made long
	 * after the page (RESEARCH Pitfall 4), in seq order. One statement for the whole page: at most
	 * FEED_PAGE_SIZE targets, below SQLite's limit of bound parameters.
	 */
	private withLatestEdits(viewer: Viewer, events: TableEvent[]): TableEvent[] {
		const targets = events
			.filter((event) => EDITABLE_TYPES.includes(event.type))
			.map((event) => event.seq);
		if (targets.length === 0) return events;
		const { events: edits } = this.readVisible(viewer, {
			where: `seq IN (SELECT MAX(seq) FROM events WHERE type = 'message.edited' AND target_seq IN (${targets.map(() => "?").join(", ")}) GROUP BY target_seq)`,
			params: targets,
			order: "ASC",
			limit: targets.length,
		});
		return mergeEvents(events, edits);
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
			this.broadcast({ v: PROTOCOL_VERSION, type: "presence", online });
		}
		return nextSweepAt(infos, now);
	}

	/** Phase 2 D-23, D-25: the seats that may receive events. An inactive seat is not one of them. */
	private viewers(): Map<string, Viewer> {
		const rows = this.sql
			.exec<{ id: string; role: string }>("SELECT id, role FROM seats WHERE status = 'active'")
			.toArray();
		return new Map(rows.map((row) => [row.id, { id: row.id, role: row.role as Role }]));
	}

	/**
	 * ACCS-06, Phase 2 D-25: the only code that puts events in a socket frame. Each socket gets
	 * what its own seat may see (core visibleTo), and no frame at all when that is nothing, so
	 * not even the existence of a hidden event shows. The quote of an answer is worked out for each
	 * seat too (wireEvent). One failing socket never stops the others.
	 */
	private fanOutEvents(events: readonly StoredEvent[]): void {
		const viewers = this.viewers();
		const quoted = this.quotedBy(events);
		for (const ws of this.ctx.getWebSockets()) {
			if (ws.readyState !== WebSocket.OPEN) continue;
			try {
				const attachment = ws.deserializeAttachment() as SocketAttachment | null;
				const viewer = attachment ? viewers.get(attachment.seatId) : undefined;
				if (!viewer) continue;
				const visible = events.filter((event) => visibleTo(event, viewer));
				if (visible.length === 0) continue;
				ws.send(
					JSON.stringify({
						v: PROTOCOL_VERSION,
						type: "events",
						events: visible.map((event) => wireEvent(event, quoted, viewer)),
					} satisfies ServerMessage),
				);
			} catch {
				// The socket died between the check and the send; its close handler cleans up.
			}
		}
	}

	/**
	 * ACCS-06, Phase 2 D-25: the only code that reads events for an HTTP answer. Scans the log by
	 * seq in batches and keeps the rows the viewer may see until it has one more than `limit`, so
	 * `hasMore` speaks of visible rows only and never hints at a hidden one. With
	 * `count: "scanned"` it looks at exactly one batch of `limit` rows instead (catchUp), and
	 * `scannedThrough` is the last of them (null when there was none). Events come back oldest
	 * first, whatever the scan order. Quotes are looked up after the cut, only for what leaves.
	 */
	private readVisible(
		viewer: Viewer,
		{ where, params, order, limit, count = "visible" }: EventQuery,
	): { events: TableEvent[]; hasMore: boolean; scannedThrough: number | null } {
		const batch = count === "scanned" ? limit : READ_BATCH;
		const visible: StoredEvent[] = [];
		let scanned: number | null = null;
		while (visible.length <= limit) {
			const from: string = scanned === null ? "" : ` AND seq ${order === "ASC" ? ">" : "<"} ?`;
			const rows: EventRow[] = this.sql
				.exec<EventRow>(
					`SELECT ${EVENT_COLUMNS} FROM events WHERE (${where})${from} ORDER BY seq ${order} LIMIT ${batch}`,
					...params,
					...(scanned === null ? [] : [scanned]),
				)
				.toArray();
			for (const row of rows) {
				const event = toEvent(row);
				if (visibleTo(event, viewer)) visible.push(event);
			}
			scanned = rows.at(-1)?.seq ?? scanned;
			if (rows.length < batch || count === "scanned") break;
		}
		const events = visible.slice(0, limit);
		if (order === "DESC") events.reverse();
		const quoted = this.quotedBy(events);
		return {
			events: events.map((event) => wireEvent(event, quoted, viewer)),
			hasMore: visible.length > limit,
			scannedThrough: scanned,
		};
	}

	/**
	 * FEED-11: the messages a batch answers, each with its newest edit, in one statement (none when
	 * nothing answers anything). Not filtered: it only feeds wireEvent, which asks visibleTo for each
	 * reader. The ids go as one JSON parameter, because a catch-up page can answer CATCH_UP_PAGE
	 * messages and SQLite takes 100 parameters here (T-02.1-06-05).
	 */
	private quotedBy(events: readonly StoredEvent[]): QuotedMessages {
		const seqs = new Set(events.flatMap(({ replyTo }) => (replyTo === null ? [] : [replyTo])));
		if (seqs.size === 0) return quotedMessages([]);
		const ids = JSON.stringify([...seqs]);
		const rows = this.sql
			.exec<EventRow>(
				`SELECT ${EVENT_COLUMNS} FROM events
				WHERE seq IN (SELECT value FROM json_each(?))
					OR seq IN (SELECT MAX(seq) FROM events WHERE type = 'message.edited'
						AND target_seq IN (SELECT value FROM json_each(?)) GROUP BY target_seq)`,
				ids,
				ids,
			)
			.toArray();
		return quotedMessages(rows.map(toEvent));
	}

	/** One stored event as a command answers it to its author, through the same filter as any read. */
	private readEvent(viewer: Viewer, seq: number): Result<TableEvent> {
		const [event] = this.readVisible(viewer, {
			where: "seq = ?",
			params: [seq],
			order: "ASC",
			limit: 1,
		}).events;
		return event ? ok(event) : fail("internal");
	}

	/**
	 * Sends the same message to every open socket of this table (T-06-05: a room only holds its
	 * own sockets). Events are excluded by type: they differ per seat and go through fanOutEvents.
	 */
	private broadcast(message: Exclude<ServerMessage, { type: "events" }>): void {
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
				"SELECT id, device_id, role, kind, display_name, joined_at, status FROM seats ORDER BY joined_at, id",
			)
			.toArray()
			.map(toSeat);
	}

	/** Every seat (inactive ones too: old messages keep their author's name) with its revision. */
	private seatList(): SeatList {
		const row = this.sql
			.exec<{ seats_revision: number }>("SELECT seats_revision FROM table_meta LIMIT 1")
			.toArray()[0];
		return { revision: row?.seats_revision ?? 0, items: this.seats() };
	}

	/** Called inside the transaction of every write that changes the seat list. */
	private bumpSeatsRevision(): void {
		this.sql.exec("UPDATE table_meta SET seats_revision = seats_revision + 1");
	}

	/**
	 * The one place that finds the active seat of a device. Without one: seat_moved when a recovery
	 * code took it to another device (Phase 2 D-22), else not_member. Every method that acts for a
	 * device comes through here, so the old device gets the same refusal everywhere.
	 */
	private memberOf(deviceId: string): Result<{ id: string; role: Role }> {
		const row = this.sql
			.exec<{ id: string; role: string }>(
				"SELECT id, role FROM seats WHERE device_id = ? AND status = 'active'",
				deviceId,
			)
			.toArray()[0];
		if (row) return ok({ id: row.id, role: row.role as Role });
		const moved = this.sql
			.exec("SELECT 1 FROM seat_moves WHERE device_id = ?", deviceId)
			.toArray()[0];
		return fail(moved ? "seat_moved" : "not_member");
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

	/** Players taking up a place at the table (an inactive seat frees its own). */
	private playerCount(): number {
		const row = this.sql
			.exec<{ n: number }>(
				"SELECT COUNT(*) AS n FROM seats WHERE role = 'player' AND status = 'active'",
			)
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
