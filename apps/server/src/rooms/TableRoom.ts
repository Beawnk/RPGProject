import { DurableObject } from "cloudflare:workers";
import {
	INVITE_TTL_MS,
	can,
	fail,
	inviteStatus,
	ok,
	type ActiveInvite,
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
type EventRow = { seq: number; type: string; seat_id: string; body: string; created_at: number };
type TableMetaRow = { id: string; name: string; created_at: number };
type InviteRow = {
	code: string;
	created_at: number;
	expires_at: number;
	revoked_at: number | null;
};

export type JoinOutcome = { alreadyMember: boolean; tableName: string; role: Role };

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
});

/**
 * One object per table (getByName(tableId)). All table rules run here, single-threaded,
 * over the table's own SQLite. Events store the seat id, never the display name.
 */
export class TableRoom extends DurableObject<Env> {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		void ctx.blockConcurrencyWhile(async () => runMigrations(ctx.storage, TABLE_ROOM_MIGRATIONS));
	}

	/** Creates the table with its creator as the GM seat (D-23). Idempotent: a second call is a no-op. */
	init(input: InitTableInput): Result<{ created: boolean }> {
		return this.ctx.storage.transactionSync(() => {
			const existing = this.sql.exec("SELECT id FROM table_meta LIMIT 1").toArray()[0];
			if (existing) return ok({ created: false });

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
			return ok({ created: true });
		});
	}

	/** D1: the active invite (if any), when the last one expired and how many players sit here. */
	getInvite(deviceId: string, now: number): Result<InviteState> {
		const allowed = this.checkInviteManager(deviceId);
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

	/**
	 * D-18, D-19: revokes the active invite (if any) and stores the new code, valid for
	 * INVITE_TTL_MS. Check and writes in one synchronous transaction (Pitfall 3).
	 */
	setInvite(deviceId: string, code: string, now: number): Result<ActiveInvite> {
		return this.ctx.storage.transactionSync(() => {
			const allowed = this.checkInviteManager(deviceId);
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
		return this.ctx.storage.transactionSync((): Result<{ revoked: boolean }> => {
			const allowed = this.checkInviteManager(deviceId);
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
		return this.ctx.storage.transactionSync((): Result<JoinOutcome> => {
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
			this.sql.exec(
				"INSERT INTO events (type, seat_id, body, created_at) VALUES ('member.joined', ?, '', ?)",
				seatId,
				now,
			);
			return ok({ alreadyMember: false, tableName: meta.name, role: "player" });
		});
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

	/** D-11: the whole feed, ordered by seq, for a device that has a seat at this table. */
	snapshot(deviceId: string): Result<Snapshot> {
		const meta = this.sql
			.exec<TableMetaRow>("SELECT id, name, created_at FROM table_meta LIMIT 1")
			.toArray()[0];
		if (!meta) return fail("table_not_found");

		const mySeat = this.sql
			.exec<{ id: string }>("SELECT id FROM seats WHERE device_id = ?", deviceId)
			.toArray()[0];
		if (!mySeat) return fail("not_member");

		const seats = this.sql
			.exec<SeatRow>(
				"SELECT id, device_id, role, kind, display_name, joined_at FROM seats ORDER BY joined_at, id",
			)
			.toArray()
			.map(toSeat);
		const events = this.sql
			.exec<EventRow>("SELECT seq, type, seat_id, body, created_at FROM events ORDER BY seq")
			.toArray()
			.map(toEvent);

		return ok({
			table: { id: meta.id, name: meta.name, createdAt: meta.created_at },
			mySeatId: mySeat.id,
			seats,
			events,
		});
	}

	private meta(): TableMetaRow | undefined {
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

	/** T-04-02: only a seat allowed to manage invites (the GM) gets past this. */
	private checkInviteManager(deviceId: string): Result<{ role: Role }> {
		if (!this.meta()) return fail("table_not_found");
		const seat = this.sql
			.exec<{ role: string }>("SELECT role FROM seats WHERE device_id = ?", deviceId)
			.toArray()[0];
		if (!seat) return fail("not_member");
		const role = seat.role as Role;
		if (!can({ role }, "invite:manage")) return fail("forbidden");
		return ok({ role });
	}
}
