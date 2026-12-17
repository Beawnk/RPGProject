/** One migration = the SQL statements that move a schema from version N-1 to N. */
export type Migration = readonly string[];

/**
 * Applies pending migrations in order, tracking the version in `_meta.schema_version`
 * (no `PRAGMA user_version`: some PRAGMAs are restricted in Durable Object SQLite).
 * Each migration runs in one synchronous transaction together with its version bump.
 */
export function runMigrations(
	storage: DurableObjectStorage,
	migrations: readonly Migration[],
): void {
	const sql = storage.sql;
	sql.exec("CREATE TABLE IF NOT EXISTS _meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
	const row = sql
		.exec<{ value: string }>("SELECT value FROM _meta WHERE key = 'schema_version'")
		.toArray()[0];
	const current = row ? Number(row.value) : 0;

	for (let version = current + 1; version <= migrations.length; version++) {
		const statements = migrations[version - 1]!;
		storage.transactionSync(() => {
			for (const statement of statements) sql.exec(statement);
			sql.exec(
				"INSERT INTO _meta (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
				String(version),
			);
		});
	}
}

export const DIRECTORY_MIGRATIONS: readonly Migration[] = [
	[
		`CREATE TABLE devices (
			id TEXT PRIMARY KEY,
			token_hash TEXT NOT NULL UNIQUE,
			display_name TEXT NOT NULL,
			created_at INTEGER NOT NULL
		)`,
		`CREATE TABLE table_reservations (
			device_id TEXT NOT NULL,
			client_cmd_id TEXT NOT NULL,
			table_id TEXT NOT NULL,
			PRIMARY KEY (device_id, client_cmd_id)
		)`,
		`CREATE TABLE memberships (
			device_id TEXT NOT NULL,
			table_id TEXT NOT NULL,
			table_name TEXT NOT NULL,
			role TEXT NOT NULL,
			joined_at INTEGER NOT NULL,
			PRIMARY KEY (device_id, table_id)
		)`,
	],
	// v2 (plan 01-04): code → table index. Rows are never deleted once a room uses the code, so a
	// replaced code answers "revoked" (never "unknown") and no code is ever handed out twice.
	[
		`CREATE TABLE invite_codes (
			code TEXT PRIMARY KEY,
			table_id TEXT NOT NULL,
			created_at INTEGER NOT NULL
		)`,
	],
];

export const TABLE_ROOM_MIGRATIONS: readonly Migration[] = [
	[
		`CREATE TABLE table_meta (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			created_at INTEGER NOT NULL
		)`,
		`CREATE TABLE seats (
			id TEXT PRIMARY KEY,
			device_id TEXT NOT NULL UNIQUE,
			role TEXT NOT NULL CHECK (role IN ('gm', 'player')),
			kind TEXT NOT NULL DEFAULT 'human',
			display_name TEXT NOT NULL,
			joined_at INTEGER NOT NULL
		)`,
		// seq is the rowid of an append-only table, so it only grows. audience is ready for Phase 2.
		`CREATE TABLE events (
			seq INTEGER PRIMARY KEY,
			type TEXT NOT NULL,
			seat_id TEXT NOT NULL,
			body TEXT NOT NULL DEFAULT '',
			audience TEXT NOT NULL DEFAULT 'table',
			client_cmd_id TEXT,
			created_at INTEGER NOT NULL,
			UNIQUE (seat_id, client_cmd_id)
		)`,
	],
	// v2 (plan 01-04): every invite this table ever had; at most one is active (D-19).
	[
		`CREATE TABLE invites (
			code TEXT PRIMARY KEY,
			created_at INTEGER NOT NULL,
			expires_at INTEGER NOT NULL,
			revoked_at INTEGER
		)`,
	],
	// v3 (plan 01-06): one-time WebSocket tickets. In SQL, not memory, so a ticket issued just
	// before the object hibernates still works (Open Question 7). Single use, 60 s lifetime.
	[
		`CREATE TABLE ws_tickets (
			ticket TEXT PRIMARY KEY,
			seat_id TEXT NOT NULL,
			expires_at INTEGER NOT NULL
		)`,
	],
];
