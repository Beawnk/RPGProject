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
	// v3 (plan 02-13, Phase 2 D-22): when the seat of this row went to another device (NULL = the
	// device still has it). The row stays, so the old device can be told which table it lost.
	["ALTER TABLE memberships ADD COLUMN moved_at INTEGER"],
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
	// v4 (plan 02-01, Phase 2): chapters, per-seat visibility, edits, read cursors and seat
	// recovery. It ships as one version, so it also creates what plans 02-02 and 02-12 to 02-15
	// use. FROZEN after plan 02-01: a later need goes in v5, never here.
	[
		// events: the chapter a row belongs to (NULL = table level, the Conversa), the seats a
		// whisper goes to (JSON array, NULL = audience decides) and the message an edit targets.
		"ALTER TABLE events ADD COLUMN chapter_number INTEGER",
		"ALTER TABLE events ADD COLUMN recipients TEXT",
		"ALTER TABLE events ADD COLUMN target_seq INTEGER",
		"CREATE INDEX events_by_chapter ON events (chapter_number, seq)",
		"CREATE INDEX events_by_target ON events (target_seq) WHERE target_seq IS NOT NULL",
		// Phase 2 D-35: one counter per list, bumped in the same transaction as every change, so
		// clients order lists that differ only by a title (no event, no seq).
		"ALTER TABLE table_meta ADD COLUMN chapters_revision INTEGER NOT NULL DEFAULT 0",
		"ALTER TABLE table_meta ADD COLUMN seats_revision INTEGER NOT NULL DEFAULT 0",
		// FEED-06, Phase 2 D-30: keyed by number inside the table; closed_at NULL = open (at most
		// one, enforced in the transaction that opens the next).
		`CREATE TABLE chapters (
			number INTEGER PRIMARY KEY,
			title TEXT,
			opened_at INTEGER NOT NULL,
			closed_at INTEGER
		)`,
		`CREATE TABLE read_cursors (
			seat_id TEXT NOT NULL,
			channel TEXT NOT NULL,
			seq INTEGER NOT NULL,
			PRIMARY KEY (seat_id, channel)
		)`,
		`CREATE TABLE recovery_codes (
			code TEXT PRIMARY KEY,
			seat_id TEXT NOT NULL,
			created_at INTEGER NOT NULL,
			expires_at INTEGER NOT NULL,
			revoked_at INTEGER,
			used_at INTEGER,
			used_by_device_id TEXT,
			moved_from_device_id TEXT
		)`,
		`CREATE TABLE seat_moves (
			device_id TEXT PRIMARY KEY,
			seat_id TEXT NOT NULL,
			moved_at INTEGER NOT NULL
		)`,
		// seats rebuilt: SQLite cannot drop NOT NULL with ALTER. device_id becomes nullable (an
		// inactive seat has no device, Phase 2 D-23), kind gets its CHECK (IN-09) and status is new.
		`CREATE TABLE seats_v4 (
			id TEXT PRIMARY KEY,
			device_id TEXT UNIQUE,
			role TEXT NOT NULL CHECK (role IN ('gm', 'player')),
			kind TEXT NOT NULL DEFAULT 'human' CHECK (kind IN ('human', 'ai')),
			status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
			display_name TEXT NOT NULL,
			joined_at INTEGER NOT NULL
		)`,
		`INSERT INTO seats_v4 (id, device_id, role, kind, display_name, joined_at)
			SELECT id, device_id, role, kind, display_name, joined_at FROM seats`,
		"DROP TABLE seats",
		"ALTER TABLE seats_v4 RENAME TO seats",
		// Phase 2 D-18 / D-31: the story messages of a Phase 1 table become a closed "Sessão 1"
		// (opened at the first, closed at the last). A table with only system events gets no
		// chapter at all (D-36): the HAVING drops the single aggregate row when nothing matched.
		`INSERT INTO chapters (number, title, opened_at, closed_at)
			SELECT 1, NULL, MIN(created_at), MAX(created_at) FROM events
			WHERE type IN ('narration', 'action', 'speech') HAVING COUNT(*) > 0`,
		"UPDATE events SET chapter_number = 1 WHERE type IN ('narration', 'action', 'speech')",
		`INSERT INTO events (type, seat_id, body, audience, chapter_number, created_at)
			SELECT 'chapter.closed',
				(SELECT id FROM seats WHERE role = 'gm' ORDER BY joined_at LIMIT 1),
				'', 'table', 1, closed_at
			FROM chapters WHERE number = 1`,
	],
	// v5 (plan 02.1-01, Phase 2.1): a message is a list of blocks (FEED-10, D-01) and may answer
	// another one (FEED-11). It holds everything the whole phase needs, so it also creates
	// `reply_to_seq`, which plan 02.1-06 starts to use. FROZEN after plan 02.1-01: a later need goes
	// in v6, never here.
	[
		// blocks: JSON array of { type, text } (NULL = a line of the system).
		"ALTER TABLE events ADD COLUMN blocks TEXT",
		// The message this one answers (NULL = none).
		"ALTER TABLE events ADD COLUMN reply_to_seq INTEGER",
		// D-07: what was written before becomes messages of one block. `body` stays as it was, a
		// backup nobody reads. Edits first: they copy the block type from the original, whose `type`
		// the next statement changes.
		`UPDATE events SET blocks = json_array(json_object('type',
			(SELECT original.type FROM events AS original WHERE original.seq = events.target_seq), 'text', body))
			WHERE type = 'message.edited'`,
		`UPDATE events SET blocks = json_array(json_object('type', type, 'text', body)), type = 'message'
			WHERE type IN ('narration', 'action', 'speech', 'ooc')`,
	],
];
