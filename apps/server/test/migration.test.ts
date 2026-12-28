import { describe, expect, it } from "vitest";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { OpenedChapter } from "@rpg/core";
import type { Directory } from "../src/rooms/Directory";
import {
	DIRECTORY_MIGRATIONS,
	TABLE_ROOM_MIGRATIONS,
	runMigrations,
} from "../src/rooms/migrations";
import type { TableRoom } from "../src/rooms/TableRoom";
import {
	createDevice,
	openChapter,
	postStory,
	snapshotOf,
	type CreatedDevice,
	textOf,
} from "./helpers";

/** Times of the rows a Phase 1 table had (ms, increasing). */
const T = { created: 1_000, joined: 2_000, narration: 3_000, action: 4_000, speech: 5_000 };

type V3Table = { tableId: string; gm: CreatedDevice; player: CreatedDevice; gmSeat: string };

/**
 * Phase 2 D-31: builds a room exactly as Phase 1 left it (schema v3, real device ids so the
 * snapshot can be read over HTTP), then evicts it so the next request runs the constructor, which
 * migrates any object that already has `_meta`.
 */
async function v3Table(withStory: boolean): Promise<V3Table> {
	const gm = await createDevice("Bea");
	const player = await createDevice("Ana");
	const tableId = crypto.randomUUID();
	const gmSeat = crypto.randomUUID();
	const playerSeat = crypto.randomUUID();
	const stub = env.TABLE_ROOM.getByName(tableId);
	await runInDurableObject(stub, (_room: TableRoom, state) => {
		runMigrations(state.storage, TABLE_ROOM_MIGRATIONS.slice(0, 3));
		const sql = state.storage.sql;
		sql.exec(
			"INSERT INTO table_meta (id, name, created_at) VALUES (?, 'Mesa da Fase 1', ?)",
			tableId,
			T.created,
		);
		sql.exec(
			"INSERT INTO seats (id, device_id, role, kind, display_name, joined_at) VALUES (?, ?, 'gm', 'human', 'Bea', ?)",
			gmSeat,
			gm.deviceId,
			T.created,
		);
		sql.exec(
			"INSERT INTO seats (id, device_id, role, kind, display_name, joined_at) VALUES (?, ?, 'player', 'human', 'Ana', ?)",
			playerSeat,
			player.deviceId,
			T.joined,
		);
		const insert = (type: string, seat: string, body: string, at: number, cmd: string | null) =>
			sql.exec(
				"INSERT INTO events (type, seat_id, body, client_cmd_id, created_at) VALUES (?, ?, ?, ?, ?)",
				type,
				seat,
				body,
				cmd,
				at,
			);
		insert("table.created", gmSeat, "", T.created, null);
		insert("member.joined", playerSeat, "", T.joined, null);
		if (withStory) {
			insert("narration", gmSeat, "A porta range.", T.narration, "cmd_fase1_narration_01");
			insert("action", playerSeat, "Abro a porta.", T.action, "cmd_fase1_action_00001");
			insert("speech", playerSeat, "Quem está aí?", T.speech, "cmd_fase1_speech_00001");
		}
	});
	await evictDurableObject(stub);
	return { tableId, gm, player, gmSeat };
}

/** Raw state of the room after the migration ran (its constructor runs on this call). */
function rawState(tableId: string) {
	return runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) => {
		const sql = state.storage.sql;
		return {
			version: sql
				.exec<{ value: string }>("SELECT value FROM _meta WHERE key = 'schema_version'")
				.one().value,
			chapters: sql
				.exec<{ number: number; title: string | null; opened_at: number; closed_at: number }>(
					"SELECT number, title, opened_at, closed_at FROM chapters ORDER BY number",
				)
				.toArray(),
			events: sql
				.exec<{ seq: number; type: string; chapter_number: number | null; seat_id: string }>(
					"SELECT seq, type, chapter_number, seat_id FROM events ORDER BY seq",
				)
				.toArray(),
			seats: sql
				.exec<{ id: string; device_id: string; display_name: string; status: string }>(
					"SELECT id, device_id, display_name, status FROM seats ORDER BY joined_at",
				)
				.toArray(),
			revisions: sql
				.exec<{ chapters_revision: number; seats_revision: number }>(
					"SELECT chapters_revision, seats_revision FROM table_meta",
				)
				.one(),
		};
	});
}

describe("TableRoom migration v3 → v4 (Phase 2 D-18, D-31)", () => {
	it("puts the Phase 1 story in a closed Sessão 1, all in SQL", async () => {
		const { tableId, gm, player, gmSeat } = await v3Table(true);
		const state = await rawState(tableId);

		expect(state.version).toBe("5");
		expect(state.chapters).toEqual([
			{ number: 1, title: null, opened_at: T.narration, closed_at: T.speech },
		]);
		expect(state.events.map((e) => [e.type, e.chapter_number])).toEqual([
			["table.created", null],
			["member.joined", null],
			["message", 1],
			["message", 1],
			["message", 1],
			["chapter.closed", 1],
		]);
		// The end line is the newest row, written by the GM seat.
		expect(state.events.at(-1)).toMatchObject({ type: "chapter.closed", seat_id: gmSeat });
		expect(state.seats).toEqual([
			{ id: gmSeat, device_id: gm.deviceId, display_name: "Bea", status: "active" },
			expect.objectContaining({
				device_id: player.deviceId,
				display_name: "Ana",
				status: "active",
			}),
		]);
		expect(state.revisions).toEqual({ chapters_revision: 0, seats_revision: 0 });
	});

	it("serves the migrated table to the GM and the player, refuses a story post, and opens Sessão 2", async () => {
		const { tableId, gm, player } = await v3Table(true);

		for (const device of [gm, player]) {
			const snapshot = await snapshotOf(device.token, tableId);
			expect(snapshot.chapters).toEqual({
				revision: 0,
				items: [{ number: 1, title: null, openedAt: T.narration, closedAt: T.speech }],
			});
			expect(snapshot.story?.chapterNumber).toBe(1);
			expect(
				snapshot.story?.page.events.map((e) => [e.blocks[0]?.type ?? e.type, textOf(e)]),
			).toEqual([
				["narration", "A porta range."],
				["action", "Abro a porta."],
				["speech", "Quem está aí?"],
				["chapter.closed", ""],
			]);
			expect(snapshot.conversation.events.map((e) => e.type)).toEqual([
				"table.created",
				"member.joined",
			]);
		}

		const refused = await postStory(gm.token, tableId, { type: "narration", text: "Ainda não." });
		expect(refused.status).toBe(409);
		expect(await refused.json()).toEqual({ error: "no_open_chapter" });

		const opened = await openChapter(gm.token, tableId);
		expect(opened.status).toBe(201);
		const body = await opened.json<OpenedChapter>();
		expect(body.number).toBe(2);
		expect(body.chapters.revision).toBe(1);
		expect(body.chapters.items.map((c) => [c.number, c.closedAt === null])).toEqual([
			[1, false],
			[2, true],
		]);
	});

	it("migrates a table with only system events to zero chapters, and its first opening is Sessão 1 (D-36)", async () => {
		const { tableId, gm } = await v3Table(false);
		const state = await rawState(tableId);
		expect(state.chapters).toEqual([]);
		expect(state.events.map((e) => [e.type, e.chapter_number])).toEqual([
			["table.created", null],
			["member.joined", null],
		]);
		expect((await snapshotOf(gm.token, tableId)).story).toBeNull();

		const opened = await openChapter(gm.token, tableId);
		expect(opened.status).toBe(201);
		expect((await opened.json<OpenedChapter>()).number).toBe(1);
	});

	it("changes nothing when the constructor runs again", async () => {
		const { tableId } = await v3Table(true);
		const first = await rawState(tableId);
		await evictDurableObject(env.TABLE_ROOM.getByName(tableId));
		const second = await rawState(tableId);
		expect(second.version).toBe("5");
		expect(second).toEqual(first);
	});
});

describe("Directory migration v2 → v3 (plan 02-13, Phase 2 D-22)", () => {
	/** A Directory as Phase 1 left it (schema v2), with a device in two tables, then evicted. */
	async function v2Directory() {
		const stub = env.DIRECTORY.getByName(`v2-${crypto.randomUUID()}`);
		await runInDurableObject(stub, async (_directory: Directory, state) => {
			await state.storage.deleteAll();
			runMigrations(state.storage, DIRECTORY_MIGRATIONS.slice(0, 2));
			const sql = state.storage.sql;
			sql.exec(
				"INSERT INTO devices (id, token_hash, display_name, created_at) VALUES ('old', 'hash-old', 'Ana', 1), ('new', 'hash-new', 'Ana', 2)",
			);
			sql.exec(
				"INSERT INTO memberships (device_id, table_id, table_name, role, joined_at) VALUES ('old', 't1', 'A Sala Escura', 'player', 10), ('old', 't2', 'Outra Mesa', 'gm', 20)",
			);
			sql.exec("INSERT INTO invite_codes (code, table_id, created_at) VALUES ('K7M3QX', 't1', 5)");
			const columns = sql.exec<{ name: string }>("PRAGMA table_info(memberships)").toArray();
			expect(columns.map((column) => column.name)).not.toContain("moved_at");
		});
		await evictDurableObject(stub);
		return stub;
	}
	const versionOf = (stub: DurableObjectStub<Directory>) =>
		runInDurableObject(
			stub,
			(_directory: Directory, state) =>
				state.storage.sql
					.exec<{ value: string }>("SELECT value FROM _meta WHERE key = 'schema_version'")
					.one().value,
		);
	const tableIdsOf = async (stub: DurableObjectStub<Directory>, deviceId: string) => {
		const result = await stub.listTables(deviceId);
		return result.ok ? result.value.tables.map((table) => table.tableId) : [];
	};

	it("keeps every row, and nobody has moved", async () => {
		const stub = await v2Directory();
		expect(await tableIdsOf(stub, "old")).toEqual(["t2", "t1"]);
		expect(await versionOf(stub)).toBe("3");
		expect(await stub.deviceByTokenHash("hash-old")).toMatchObject({ ok: true });
		expect(await stub.tableForCode("K7M3QX")).toEqual({ ok: true, value: { tableId: "t1" } });

		await evictDurableObject(stub);
		expect(await tableIdsOf(stub, "old")).toEqual(["t2", "t1"]);
		expect(await versionOf(stub)).toBe("3");
	});

	it("moves a row that came from v2, in that table only, and a new join takes it back", async () => {
		const stub = await v2Directory();
		await stub.moveMembership("old", "new", "t1", "A Sala Escura", "player", 30);
		expect(await tableIdsOf(stub, "old")).toEqual(["t2"]);
		expect(await tableIdsOf(stub, "new")).toEqual(["t1"]);
		// A rename of the old device no longer reaches the table it lost.
		expect(await stub.renameDevice("old", "Aninha")).toEqual({
			ok: true,
			value: { tableIds: ["t2"] },
		});

		await stub.upsertMembership("old", "t1", "A Sala Escura", "player", 40);
		expect(await tableIdsOf(stub, "old")).toEqual(["t2", "t1"]);
	});
});
