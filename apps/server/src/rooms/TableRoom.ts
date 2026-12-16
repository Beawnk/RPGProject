import { DurableObject } from "cloudflare:workers";
import {
	fail,
	ok,
	type EventType,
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
}
