import { describe, expect, it } from "vitest";
import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { errorBodySchema, snapshotSchema } from "@rpg/core";
import type { TableRoom } from "../src/rooms/TableRoom";
import {
	authed,
	call,
	cmdId,
	createDevice,
	createTable,
	json,
	postStory,
	seatIdOf,
	snapshotOf,
	tableWith,
	visibleEvents,
} from "./helpers";

describe("GET /api/health", () => {
	it("answers without a token", async () => {
		const response = await call("/api/health");
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ ok: true });
	});
});

describe("POST /api/devices (ACCS-03)", () => {
	it("creates a device from a display name only and returns a token", async () => {
		const response = await call("/api/devices", json({ displayName: "  Bea  " }));
		expect(response.status).toBe(201);
		const body = await response.json<{ deviceId: string; displayName: string; token: string }>();
		expect(body.displayName).toBe("Bea");
		expect(body.deviceId).toMatch(/^[0-9a-f-]{36}$/);
		expect(body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(Object.keys(body).sort()).toEqual(["deviceId", "displayName", "token"]);
	});

	it("rejects an extra field such as email or password with 400 invalid_input", async () => {
		for (const extra of [{ email: "bea@example.com" }, { password: "segredo" }]) {
			const response = await call("/api/devices", json({ displayName: "Bea", ...extra }));
			expect(response.status).toBe(400);
			expect(await response.json()).toEqual({ error: "invalid_input" });
		}
	});

	it("rejects an empty or whitespace-only name, accepts 32 code points and rejects 33", async () => {
		expect((await call("/api/devices", json({ displayName: " \t " }))).status).toBe(400);
		expect((await call("/api/devices", json({ displayName: "x".repeat(32) }))).status).toBe(201);
		expect((await call("/api/devices", json({ displayName: "x".repeat(33) }))).status).toBe(400);
	});

	it("rejects a body that is not JSON with 400 invalid_input", async () => {
		const response = await call("/api/devices", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: "{not json",
		});
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: "invalid_input" });
	});

	it("GET /api/devices/me returns the identity of the token", async () => {
		const device = await createDevice("Ana");
		const response = await call("/api/devices/me", authed(device.token));
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ deviceId: device.deviceId, displayName: "Ana" });
	});
});

describe("authorization", () => {
	it("answers 401 unauthorized without a valid Bearer token", async () => {
		const requests: [string, RequestInit | undefined][] = [
			["/api/devices/me", undefined],
			["/api/tables", json({ name: "Mesa", clientCmdId: cmdId() })],
			["/api/tables/00000000-0000-4000-8000-000000000000/snapshot", undefined],
			["/api/qualquer-coisa", undefined],
			["/api/devices/me", authed("token-que-nao-existe-1234567890")],
		];
		for (const [path, init] of requests) {
			const response = await call(path, init);
			expect(response.status, path).toBe(401);
			expect(await response.json()).toEqual({ error: "unauthorized" });
		}
	});
});

describe("tables", () => {
	it("creates a table and seats the creator as the GM (D-23)", async () => {
		const gm = await createDevice("Mestra");
		const created = await createTable(gm.token, "A Torre");
		expect(created.status).toBe(201);
		const { tableId } = await created.json<{ tableId: string }>();

		const response = await call(`/api/tables/${tableId}/snapshot`, authed(gm.token));
		expect(response.status).toBe(200);
		const snapshot = snapshotSchema.parse(await response.json());

		expect(snapshot.table).toMatchObject({ id: tableId, name: "A Torre" });
		expect(snapshot.seats.items).toHaveLength(1);
		const [seat] = snapshot.seats.items;
		expect(seat).toMatchObject({ role: "gm", kind: "human", displayName: "Mestra" });
		expect(snapshot.mySeatId).toBe(seat!.id);
		expect(visibleEvents(snapshot)).toHaveLength(1);
		expect(visibleEvents(snapshot)[0]).toMatchObject({
			seq: 1,
			type: "table.created",
			seatId: seat!.id,
		});
	});

	it("repeating the same clientCmdId returns the same table with one table.created", async () => {
		const gm = await createDevice("Mestra");
		const clientCmdId = cmdId();
		const first = await createTable(gm.token, "Mesa repetida", clientCmdId);
		const second = await createTable(gm.token, "Mesa repetida", clientCmdId);
		expect(first.status).toBe(201);
		expect(second.status).toBe(201);
		const { tableId } = await first.json<{ tableId: string }>();
		expect(await second.json()).toEqual({ tableId });

		const snapshot = snapshotSchema.parse(
			await (await call(`/api/tables/${tableId}/snapshot`, authed(gm.token))).json(),
		);
		expect(visibleEvents(snapshot).filter((e) => e.type === "table.created")).toHaveLength(1);
		expect(snapshot.seats.items.filter((s) => s.role === "gm")).toHaveLength(1);
	});

	it("a retry with an edited name keeps the first name in the table and in my tables (WR-04)", async () => {
		const gm = await createDevice("Mestra");
		const clientCmdId = cmdId();
		const first = await createTable(gm.token, "Nome original", clientCmdId);
		const { tableId } = await first.json<{ tableId: string }>();
		expect((await createTable(gm.token, "Nome editado", clientCmdId)).status).toBe(201);

		const snapshot = snapshotSchema.parse(
			await (await call(`/api/tables/${tableId}/snapshot`, authed(gm.token))).json(),
		);
		expect(snapshot.table.name).toBe("Nome original");
		const mine = await (
			await call("/api/me/tables", authed(gm.token))
		).json<{
			tables: { tableId: string; tableName: string }[];
		}>();
		expect(mine.tables.find((t) => t.tableId === tableId)?.tableName).toBe("Nome original");
	});

	it("rejects an invalid create body with 400 invalid_input", async () => {
		const gm = await createDevice("Mestra");
		const response = await call(
			"/api/tables",
			authed(gm.token, json({ name: "Mesa", clientCmdId: cmdId(), extra: true })),
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: "invalid_input" });
	});

	it("answers 404 not_member to a device without a seat (T-01-02)", async () => {
		const gm = await createDevice("Mestra");
		const stranger = await createDevice("Curiosa");
		const { tableId } = await (
			await createTable(gm.token, "Mesa fechada")
		).json<{ tableId: string }>();

		const response = await call(`/api/tables/${tableId}/snapshot`, authed(stranger.token));
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: "not_member" });
	});

	it("answers 404 table_not_found to a tableId that is not a UUID (T-01-05)", async () => {
		const gm = await createDevice("Mestra");
		const response = await call("/api/tables/nao-e-uuid/snapshot", authed(gm.token));
		expect(response.status).toBe(404);
		const body = errorBodySchema.parse(await response.json());
		expect(body.error).toBe("table_not_found");
	});
});

type RawEvent = { seatId: string; body: string; to?: string[]; chapter?: number | null };

/** Writes rows straight into the log (no command sends a whisper before plan 02-04). */
function insertEvents(tableId: string, rows: RawEvent[]): Promise<void> {
	return runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) => {
		for (const { seatId, body, to, chapter = 1 } of rows) {
			state.storage.sql.exec(
				"INSERT INTO events (type, seat_id, body, audience, recipients, chapter_number, created_at) VALUES ('narration', ?, ?, ?, ?, ?, 1)",
				seatId,
				body,
				to ? "whisper" : "table",
				to ? JSON.stringify(to) : null,
				chapter,
			);
		}
	});
}

const numbered = (seatId: string, count: number, chapter: number | null = 1): RawEvent[] =>
	Array.from({ length: count }, (_, i) => ({ seatId, body: `#${i + 1}`, chapter }));

describe("GET /api/tables/:tableId/snapshot: windows (Phase 2 D-13)", () => {
	it("returns the last 50 rows of the chapter and of the Conversa, with their cursors", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		const gmSeat = await seatIdOf(gm.token, tableId);
		await insertEvents(tableId, [...numbered(gmSeat, 51), ...numbered(gmSeat, 60, null)]);

		const snapshot = snapshotSchema.parse(await snapshotOf(gm.token, tableId));
		const story = snapshot.story!.page;
		expect(story.events.map((e) => e.body)).toEqual(
			Array.from({ length: 50 }, (_, i) => `#${i + 2}`),
		);
		expect(story).toMatchObject({
			hasMoreBefore: true,
			hasMoreAfter: false,
			beforeCursor: story.events[0]!.seq,
			afterCursor: story.events[49]!.seq,
		});
		expect(snapshot.conversation.events).toHaveLength(50);
		expect(snapshot.conversation.hasMoreBefore).toBe(true);
		expect(snapshot.headSeq).toBe(snapshot.conversation.events[49]!.seq);
	});

	it("says there is nothing before at exactly 50 rows", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		await insertEvents(tableId, numbered(await seatIdOf(gm.token, tableId), 50));
		const { story } = await snapshotOf(gm.token, tableId);
		expect(story!.page.events).toHaveLength(50);
		expect(story!.page.hasMoreBefore).toBe(false);
	});

	it("limits snapshot reads per device without touching the message budget (T-02-02-02)", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		for (let i = 1; i <= 60; i++) await snapshotOf(gm.token, tableId);
		const blocked = await call(`/api/tables/${tableId}/snapshot`, authed(gm.token));
		expect(blocked.status).toBe(429);
		expect(await blocked.json()).toEqual({ error: "rate_limited" });
		const post = await postStory(gm.token, tableId, { type: "narration", text: "Ainda posso." });
		expect(post.status).toBe(201);
	});
});

describe("GET /api/tables/:tableId/snapshot: what each seat gets (ACCS-06, Phase 2 D-25)", () => {
	it("gives a whisper to its author, its recipient and the GM, and hides it from a third player", async () => {
		const { gm, players, tableId } = await tableWith(["Ana", "Bia", "Caio"], { chapter: true });
		const [ana, bia, caio] = players;
		const anaSeat = await seatIdOf(ana!.token, tableId);
		const biaSeat = await seatIdOf(bia!.token, tableId);
		await insertEvents(tableId, [
			{ seatId: anaSeat, body: "segredo-historia", to: [biaSeat] },
			{ seatId: anaSeat, body: "segredo-conversa", to: [biaSeat], chapter: null },
		]);

		for (const device of [gm, ana!, bia!]) {
			const snapshot = snapshotSchema.parse(await snapshotOf(device.token, tableId));
			const secrets = visibleEvents(snapshot).filter((e) => e.body.startsWith("segredo"));
			expect(secrets.map((e) => e.body)).toEqual(["segredo-historia", "segredo-conversa"]);
			expect(secrets[0]!.audience).toEqual({ kind: "whisper", to: [biaSeat] });
		}
		const raw = await (await call(`/api/tables/${tableId}/snapshot`, authed(caio!.token))).text();
		expect(raw).not.toContain("segredo");
	});

	it("looks past a long run of hidden rows, and hasMoreBefore never counts them", async () => {
		const { gm, players, tableId } = await tableWith(["Ana", "Caio"], { chapter: true });
		const gmSeat = await seatIdOf(gm.token, tableId);
		const anaSeat = await seatIdOf(players[0]!.token, tableId);
		// More than one batch of readVisible (200) hidden from Caio after the row he can see.
		await insertEvents(tableId, [
			{ seatId: gmSeat, body: "para todos" },
			...numbered(gmSeat, 250).map((row) => ({ ...row, to: [anaSeat] })),
		]);

		const caio = (await snapshotOf(players[1]!.token, tableId)).story!.page;
		expect(caio.events.map((e) => e.body)).toEqual(["para todos"]);
		expect(caio.hasMoreBefore).toBe(false);
		const ana = (await snapshotOf(players[0]!.token, tableId)).story!.page;
		expect(ana.events).toHaveLength(50);
		expect(ana.hasMoreBefore).toBe(true);
	});

	it("does not serve an inactive seat (T-02-02-04)", async () => {
		const { players, tableId } = await tableWith(["Ana"]);
		await runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) => {
			state.storage.sql.exec("UPDATE seats SET status = 'inactive' WHERE role = 'player'");
		});
		const response = await call(`/api/tables/${tableId}/snapshot`, authed(players[0]!.token));
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: "not_member" });
	});
});
