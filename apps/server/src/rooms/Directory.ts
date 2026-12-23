import { DurableObject } from "cloudflare:workers";
import { fail, generateInviteCode, ok, type MyTables, type Result, type Role } from "@rpg/core";
import { DIRECTORY_MIGRATIONS, runMigrations } from "./migrations";

export type DeviceIdentity = { deviceId: string; displayName: string };

/**
 * Single global object (getByName("directory")): devices, table reservations and the
 * "my tables" index. Touched at sign-up, auth and table creation, never on the feed path.
 */
export class Directory extends DurableObject<Env> {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		void ctx.blockConcurrencyWhile(async () => runMigrations(ctx.storage, DIRECTORY_MIGRATIONS));
	}

	insertDevice(
		deviceId: string,
		tokenHash: string,
		displayName: string,
		now: number,
	): Result<DeviceIdentity> {
		this.sql.exec(
			"INSERT INTO devices (id, token_hash, display_name, created_at) VALUES (?, ?, ?, ?)",
			deviceId,
			tokenHash,
			displayName,
			now,
		);
		return ok({ deviceId, displayName });
	}

	deviceByTokenHash(tokenHash: string): Result<DeviceIdentity> {
		const row = this.sql
			.exec<{ id: string; display_name: string }>(
				"SELECT id, display_name FROM devices WHERE token_hash = ?",
				tokenHash,
			)
			.toArray()[0];
		if (!row) return fail("unauthorized");
		return ok({ deviceId: row.id, displayName: row.display_name });
	}

	/** Same clientCmdId from the same device → same tableId, so a retried create never duplicates. */
	reserveTable(deviceId: string, clientCmdId: string): Result<{ tableId: string }> {
		const existing = this.sql
			.exec<{ table_id: string }>(
				"SELECT table_id FROM table_reservations WHERE device_id = ? AND client_cmd_id = ?",
				deviceId,
				clientCmdId,
			)
			.toArray()[0];
		if (existing) return ok({ tableId: existing.table_id });

		const tableId = crypto.randomUUID();
		this.sql.exec(
			"INSERT INTO table_reservations (device_id, client_cmd_id, table_id) VALUES (?, ?, ?)",
			deviceId,
			clientCmdId,
			tableId,
		);
		return ok({ tableId });
	}

	/**
	 * Reserves a fresh invite code for the table (T-04-03: crypto randomness, never reused).
	 * A collision with any code ever issued draws again, up to 5 times.
	 */
	allocateInviteCode(tableId: string, now: number): Result<{ code: string }> {
		for (let attempt = 0; attempt < 5; attempt++) {
			const code = generateInviteCode((bytes) => crypto.getRandomValues(bytes));
			const taken = this.sql.exec("SELECT 1 FROM invite_codes WHERE code = ?", code).toArray()[0];
			if (taken) continue;
			this.sql.exec(
				"INSERT INTO invite_codes (code, table_id, created_at) VALUES (?, ?, ?)",
				code,
				tableId,
				now,
			);
			return ok({ code });
		}
		return fail("internal");
	}

	/** Undoes allocateInviteCode for a code the room refused (it never reached anyone). */
	releaseInviteCode(code: string): Result<{ released: boolean }> {
		this.sql.exec("DELETE FROM invite_codes WHERE code = ?", code);
		return ok({ released: true });
	}

	tableForCode(code: string): Result<{ tableId: string }> {
		const row = this.sql
			.exec<{ table_id: string }>("SELECT table_id FROM invite_codes WHERE code = ?", code)
			.toArray()[0];
		if (!row) return fail("invite_not_found");
		return ok({ tableId: row.table_id });
	}

	upsertMembership(
		deviceId: string,
		tableId: string,
		tableName: string,
		role: Role,
		now: number,
	): Result<{ tableId: string }> {
		// moved_at = NULL: a device that sits here again has nothing left of an old move.
		this.sql.exec(
			`INSERT INTO memberships (device_id, table_id, table_name, role, joined_at) VALUES (?, ?, ?, ?, ?)
			 ON CONFLICT (device_id, table_id) DO UPDATE SET table_name = excluded.table_name, role = excluded.role, moved_at = NULL`,
			deviceId,
			tableId,
			tableName,
			role,
			now,
		);
		return ok({ tableId });
	}

	/**
	 * ACCS-05, Phase 2 D-22: the index follows a seat to its new device, for this one table (D-20).
	 * The old device's row is marked, never deleted; without an old device (null) there is only the
	 * new row to write. Idempotent, so a retried recovery repairs an index that missed the first one
	 * and keeps the time of the move.
	 */
	moveMembership(
		oldDeviceId: string | null,
		newDeviceId: string,
		tableId: string,
		tableName: string,
		role: Role,
		now: number,
	): Result<{ tableId: string }> {
		return this.ctx.storage.transactionSync(() => {
			if (oldDeviceId !== null) {
				this.sql.exec(
					"UPDATE memberships SET moved_at = IFNULL(moved_at, ?) WHERE device_id = ? AND table_id = ?",
					now,
					oldDeviceId,
					tableId,
				);
			}
			return this.upsertMembership(newDeviceId, tableId, tableName, role, now);
		});
	}

	/**
	 * D-06 / T-08-01: only this device's memberships, the most recent join first. A table whose seat
	 * went to another device is not one of them: it comes in `moved`, the newest move first, so the
	 * app can say which table it was (Phase 2 D-22).
	 */
	listTables(deviceId: string): Result<MyTables> {
		const tables = this.sql
			.exec<{ table_id: string; table_name: string; role: string; joined_at: number }>(
				"SELECT table_id, table_name, role, joined_at FROM memberships WHERE device_id = ? AND moved_at IS NULL ORDER BY joined_at DESC, table_id",
				deviceId,
			)
			.toArray()
			.map((row) => ({
				tableId: row.table_id,
				tableName: row.table_name,
				role: row.role as Role,
				joinedAt: row.joined_at,
			}));
		const moved = this.sql
			.exec<{ table_id: string; table_name: string; moved_at: number }>(
				"SELECT table_id, table_name, moved_at FROM memberships WHERE device_id = ? AND moved_at IS NOT NULL ORDER BY moved_at DESC, table_id",
				deviceId,
			)
			.toArray()
			.map((row) => ({
				tableId: row.table_id,
				tableName: row.table_name,
				movedAt: row.moved_at,
			}));
		return ok({ tables, moved });
	}

	/** D-04: the device's new name, plus the tables whose seat must be renamed too. */
	renameDevice(deviceId: string, displayName: string): Result<{ tableIds: string[] }> {
		const cursor = this.sql.exec(
			"UPDATE devices SET display_name = ? WHERE id = ?",
			displayName,
			deviceId,
		);
		if (cursor.rowsWritten === 0) return fail("unauthorized");
		const tableIds = this.sql
			.exec<{ table_id: string }>(
				"SELECT table_id FROM memberships WHERE device_id = ? AND moved_at IS NULL",
				deviceId,
			)
			.toArray()
			.map((row) => row.table_id);
		return ok({ tableIds });
	}
}
