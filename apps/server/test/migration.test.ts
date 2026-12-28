import { describe, expect, it } from "vitest";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
	applyEdits,
	snapshotSchema,
	versionsSchema,
	type OpenedChapter,
	type TableEvent,
} from "@rpg/core";
import type { Directory } from "../src/rooms/Directory";
import {
	DIRECTORY_MIGRATIONS,
	TABLE_ROOM_MIGRATIONS,
	runMigrations,
} from "../src/rooms/migrations";
import type { TableRoom } from "../src/rooms/TableRoom";
import {
	authed,
	call,
	createDevice,
	getEvents,
	getVersions,
	openChapter,
	postEdit,
	postStory,
	snapshotOf,
	textOf,
	type CreatedDevice,
} from "./helpers";

/** Times of the rows a Phase 1 table had (ms, increasing). */
const T = { created: 1_000, joined: 2_000, narration: 3_000, action: 4_000, speech: 5_000 };

/** A text with everything JSON has to escape, and what counts as more than one UTF-16 unit. */
const HARD = "Ela disse: \"não\"\nC:\\porão\\n\t'fim' 👩‍💻";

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

type EventRow = Record<string, string | number | null>;

/** Every row of the log, with every column the table has now. */
const eventRows = (tableId: string): Promise<EventRow[]> =>
	runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) =>
		state.storage.sql.exec<EventRow>("SELECT * FROM events ORDER BY seq").toArray(),
	);

const without = (row: EventRow, ...columns: string[]): EventRow =>
	Object.fromEntries(Object.entries(row).filter(([column]) => !columns.includes(column)));

/** The rows of v4Table, by what they are. Each one is its seq in the log. */
const V4 = {
	created: 1,
	opened: 2,
	narration: 3,
	action: 4,
	speech: 5,
	ooc: 6,
	whisper: 7,
	narrationEdit: 8,
	actionEdit: 9,
	speechEdit: 10,
	oocEdit: 11,
	whisperEdit: 12,
	actionEditAgain: 13,
};

/**
 * Phase 2.1 D-07: a room exactly as Phase 2 left it (schema v4), with Sessão 1 open and one row of
 * each kind of message, one edit of each, a second edit of the action and a whisper from Ana to
 * Bia. `before` is the log as it was; the next request migrates the evicted room.
 */
async function v4Table() {
	const gm = await createDevice("Bea");
	const ana = await createDevice("Ana");
	const bia = await createDevice("Bia");
	const caio = await createDevice("Caio");
	const tableId = crypto.randomUUID();
	const [gmSeat, anaSeat, biaSeat, caioSeat] = [1, 2, 3, 4].map(() => crypto.randomUUID()) as [
		string,
		string,
		string,
		string,
	];
	const stub = env.TABLE_ROOM.getByName(tableId);
	await runInDurableObject(stub, (_room: TableRoom, state) => {
		runMigrations(state.storage, TABLE_ROOM_MIGRATIONS.slice(0, 4));
		const sql = state.storage.sql;
		sql.exec(
			"INSERT INTO table_meta (id, name, created_at, chapters_revision) VALUES (?, 'Mesa da Fase 2', 1, 1)",
			tableId,
		);
		sql.exec("INSERT INTO chapters (number, opened_at) VALUES (1, 2)");
		for (const [id, { deviceId, displayName }, role] of [
			[gmSeat, gm, "gm"],
			[anaSeat, ana, "player"],
			[biaSeat, bia, "player"],
			[caioSeat, caio, "player"],
		] as const) {
			sql.exec(
				"INSERT INTO seats (id, device_id, role, display_name, joined_at) VALUES (?, ?, ?, ?, 1)",
				id,
				deviceId,
				role,
				displayName,
			);
		}
		const insert = (
			seq: number,
			type: string,
			seat: string,
			body: string,
			{ chapter = 1 as number | null, to = null as string | null, target = null as number | null },
		) =>
			sql.exec(
				`INSERT INTO events (seq, type, seat_id, body, audience, client_cmd_id, created_at, chapter_number, recipients, target_seq)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				seq,
				type,
				seat,
				body,
				to === null ? "table" : "whisper",
				`cmd_fase2_${seq.toString().padStart(8, "0")}`,
				1000 + seq,
				chapter,
				to === null ? null : JSON.stringify([to]),
				target,
			);
		insert(V4.created, "table.created", gmSeat, "", { chapter: null });
		insert(V4.opened, "chapter.opened", gmSeat, "", {});
		insert(V4.narration, "narration", gmSeat, "A prota range.", {});
		insert(V4.action, "action", anaSeat, HARD, {});
		insert(V4.speech, "speech", anaSeat, "Quem está aí?", {});
		insert(V4.ooc, "ooc", anaSeat, "Qe horas?", { chapter: null });
		insert(V4.whisper, "speech", anaSeat, "segredo um", { to: biaSeat });
		const edit = "message.edited";
		insert(V4.narrationEdit, edit, gmSeat, "A porta range.", { target: V4.narration });
		insert(V4.actionEdit, edit, anaSeat, `${HARD}!`, { target: V4.action });
		insert(V4.speechEdit, edit, anaSeat, "Quem é?", { target: V4.speech });
		insert(V4.oocEdit, edit, anaSeat, "Que horas?", { chapter: null, target: V4.ooc });
		insert(V4.whisperEdit, edit, anaSeat, "segredo dois", { to: biaSeat, target: V4.whisper });
		insert(V4.actionEditAgain, edit, anaSeat, `${HARD}?`, { target: V4.action });
	});
	const before = await eventRows(tableId);
	await evictDurableObject(stub);
	return { tableId, gm, ana, bia, caio, biaSeat, before };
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
				.exec<{
					seq: number;
					type: string;
					chapter_number: number | null;
					seat_id: string;
					body: string;
					blocks: string | null;
				}>("SELECT seq, type, chapter_number, seat_id, body, blocks FROM events ORDER BY seq")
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

describe("TableRoom migration v3 → v5, in one wake (Phase 2 D-18, D-31)", () => {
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
		// The same wake goes on to v5: the text is in the block, and `body` is as it was.
		expect(state.events.map((e) => [e.body, JSON.parse(e.blocks ?? "null") as unknown])).toEqual([
			["", null],
			["", null],
			["A porta range.", [{ type: "narration", text: "A porta range." }]],
			["Abro a porta.", [{ type: "action", text: "Abro a porta." }]],
			["Quem está aí?", [{ type: "speech", text: "Quem está aí?" }]],
			["", null],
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

describe("TableRoom migration v4 → v5 (FEED-10, Phase 2.1 D-07)", () => {
	it("every message becomes one block of its old type, and nothing else changes", async () => {
		const { tableId, before } = await v4Table();
		expect((await rawState(tableId)).version).toBe("5");
		const after = await eventRows(tableId);

		// Every column of before, the audience and the recipients of the whisper too.
		expect(after.map((row) => without(row, "type", "blocks", "reply_to_seq"))).toEqual(
			before.map((row) => without(row, "type")),
		);
		expect(after.map((row) => row.reply_to_seq)).toEqual(before.map(() => null));

		const says = (seq: number) => {
			const { type, blocks } = after.find((row) => row.seq === seq)!;
			return [type, JSON.parse((blocks as string | null) ?? "null") as unknown];
		};
		const one = (type: string, text: string) => [{ type, text }];
		expect(says(V4.created)).toEqual(["table.created", null]);
		expect(says(V4.opened)).toEqual(["chapter.opened", null]);
		expect(says(V4.narration)).toEqual(["message", one("narration", "A prota range.")]);
		expect(says(V4.action)).toEqual(["message", one("action", HARD)]);
		expect(says(V4.speech)).toEqual(["message", one("speech", "Quem está aí?")]);
		expect(says(V4.ooc)).toEqual(["message", one("ooc", "Qe horas?")]);
		expect(says(V4.whisper)).toEqual(["message", one("speech", "segredo um")]);
		// An edit has the type of its original, never the new `message` and never null.
		const edit = "message.edited";
		expect(says(V4.narrationEdit)).toEqual([edit, one("narration", "A porta range.")]);
		expect(says(V4.actionEdit)).toEqual([edit, one("action", `${HARD}!`)]);
		expect(says(V4.speechEdit)).toEqual([edit, one("speech", "Quem é?")]);
		expect(says(V4.oocEdit)).toEqual([edit, one("ooc", "Que horas?")]);
		expect(says(V4.whisperEdit)).toEqual([edit, one("speech", "segredo dois")]);
		expect(says(V4.actionEditAgain)).toEqual([edit, one("action", `${HARD}?`)]);
	});

	it("changes no row when the constructor runs again", async () => {
		const { tableId } = await v4Table();
		const first = [await rawState(tableId), await eventRows(tableId)];
		await evictDurableObject(env.TABLE_ROOM.getByName(tableId));
		expect([await rawState(tableId), await eventRows(tableId)]).toEqual(first);
	});

	it("everybody reads the table as before, and the whisper stays with who had it", async () => {
		const { tableId, gm, ana, bia, caio, biaSeat } = await v4Table();
		for (const { token } of [gm, ana, bia]) {
			// Parsed by the schema the app uses.
			const { story, conversation } = snapshotSchema.parse(await snapshotOf(token, tableId));
			const said = applyEdits(story!.page.events);
			expect(said.map((event) => event.blocks)).toEqual([
				[{ type: "narration", text: "A porta range." }],
				[{ type: "action", text: `${HARD}?` }],
				[{ type: "speech", text: "Quem é?" }],
				[{ type: "speech", text: "segredo dois" }],
			]);
			expect(said.at(-1)!.audience).toEqual({ kind: "whisper", to: [biaSeat] });
			expect(applyEdits(conversation.events).map(textOf)).toEqual(["", "Que horas?"]);
		}
		for (const read of [
			call(`/api/tables/${tableId}/snapshot`, authed(caio.token)),
			getEvents(caio.token, tableId, 0),
		]) {
			const response = await read;
			expect(response.status).toBe(200);
			const raw = await response.text();
			expect(raw).toContain("A porta range.");
			expect(raw).not.toContain("segredo");
		}
		expect((await getVersions(caio.token, tableId, V4.whisper)).status).toBe(404);
	});

	it("an old message, of the open session or of the Conversa, is edited and keeps its versions", async () => {
		const { tableId, ana, bia } = await v4Table();
		const versionsOf = async (seq: number) => {
			const response = await getVersions(bia.token, tableId, seq);
			expect(response.status).toBe(200);
			return versionsSchema.parse(await response.json()).versions.map(({ blocks }) => blocks);
		};
		const edit = async (seq: number, text: string) =>
			expect((await postEdit(ana.token, tableId, seq, { text })).status).toBe(201);

		await edit(V4.action, "Abro a porta.");
		expect(await versionsOf(V4.action)).toEqual(
			[HARD, `${HARD}!`, `${HARD}?`, "Abro a porta."].map((text) => [{ type: "action", text }]),
		);
		await edit(V4.ooc, "Que horas hoje?");
		expect(await versionsOf(V4.ooc)).toEqual(
			["Qe horas?", "Que horas?", "Que horas hoje?"].map((text) => [{ type: "ooc", text }]),
		);
	});

	it("a retry from before the update still finds its message", async () => {
		const { tableId, ana } = await v4Table();
		const clientCmdId = `cmd_fase2_${V4.speech.toString().padStart(8, "0")}`;
		const retry = { type: "speech", text: "Quem está aí?", clientCmdId };
		const response = await postStory(ana.token, tableId, retry);
		expect(response.status).toBe(201);
		expect((await response.json<{ event: TableEvent }>()).event.seq).toBe(V4.speech);
		expect(await eventRows(tableId)).toHaveLength(Object.keys(V4).length);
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
