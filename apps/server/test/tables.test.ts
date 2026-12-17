import { describe, expect, it } from "vitest";
import { errorBodySchema, snapshotSchema } from "@rpg/core";
import { authed, call, cmdId, createDevice, createTable, json } from "./helpers";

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
		expect(snapshot.seats).toHaveLength(1);
		const [seat] = snapshot.seats;
		expect(seat).toMatchObject({ role: "gm", kind: "human", displayName: "Mestra" });
		expect(snapshot.mySeatId).toBe(seat!.id);
		expect(snapshot.events).toHaveLength(1);
		expect(snapshot.events[0]).toMatchObject({ seq: 1, type: "table.created", seatId: seat!.id });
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
		expect(snapshot.events.filter((e) => e.type === "table.created")).toHaveLength(1);
		expect(snapshot.seats.filter((s) => s.role === "gm")).toHaveLength(1);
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
