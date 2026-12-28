import { describe, expect, it } from "vitest";
import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { TableRoom } from "../src/rooms/TableRoom";
import { authed, call, cmdId, createDevice, createGmTable, json, nextIp, upgrade } from "./helpers";

/** Names of every table in the object's SQLite (empty for an object that never stored anything). */
async function schemaOf(name: string): Promise<string[]> {
	return runInDurableObject(env.TABLE_ROOM.getByName(name), (_room: TableRoom, state) =>
		state.storage.sql
			.exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
			.toArray()
			.map((row) => row.name),
	);
}

describe("an id that was never a table (CR-01)", () => {
	it("refuses the public WebSocket upgrade without creating the room's storage", async () => {
		const tableId = crypto.randomUUID();
		const response = await upgrade(tableId, "qualquer-ticket");
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: "ticket_invalid" });
		expect(await schemaOf(tableId)).toEqual([]);
	});

	it("answers table_not_found on every authenticated table route and writes nothing", async () => {
		const device = await createDevice("Curiosa");
		const tableId = crypto.randomUUID();
		const seatId = crypto.randomUUID();
		const requests: [string, RequestInit][] = [
			[`/api/tables/${tableId}/snapshot`, {}],
			[`/api/tables/${tableId}/events?after=0`, {}],
			[`/api/tables/${tableId}/invite`, {}],
			[`/api/tables/${tableId}/invite`, { method: "POST" }],
			[`/api/tables/${tableId}/invite`, { method: "DELETE" }],
			[`/api/tables/${tableId}/seats/${seatId}/recovery`, {}],
			[`/api/tables/${tableId}/seats/${seatId}/recovery`, { method: "POST" }],
			[`/api/tables/${tableId}/seats/${seatId}/recovery`, { method: "DELETE" }],
			[`/api/tables/${tableId}/ws-ticket`, { method: "POST" }],
			// A valid body, so the request reaches the room (the edge would refuse an invalid one).
			[`/api/tables/${tableId}/chapters`, json({ title: "O porão", clientCmdId: cmdId() })],
			[`/api/tables/${tableId}/chapters/1`, { ...json({ title: "A cripta" }), method: "PATCH" }],
			[`/api/tables/${tableId}/chapters/1/events`, {}],
			[`/api/tables/${tableId}/chapters/1/events?from=start`, {}],
			[`/api/tables/${tableId}/chapters/1/events?before=9`, {}],
			[`/api/tables/${tableId}/chapters/1/events?after=9`, {}],
			[`/api/tables/${tableId}/conversation/events?before=9`, {}],
			[`/api/tables/${tableId}/messages/1/edits`, json({ texts: ["Oi"], clientCmdId: cmdId() })],
			[`/api/tables/${tableId}/messages/1/versions`, {}],
			[`/api/tables/${tableId}/read-cursor`, json({ channel: "conversation", seq: 0 })],
			[`/api/tables/${tableId}/chapters/1/close`, { method: "POST" }],
			[`/api/tables/${tableId}/chapters/1/reopen`, { method: "POST" }],
		];
		for (const [path, init] of requests) {
			const response = await call(path, authed(device.token, init));
			expect(response.status, `${init.method ?? "GET"} ${path}`).toBe(404);
			expect(await response.json()).toEqual({ error: "table_not_found" });
		}
		expect(await schemaOf(tableId)).toEqual([]);
	});

	it("answers 404 not_found to an /api path that matches no route (IN-04)", async () => {
		const device = await createDevice("Curiosa");
		const response = await call("/api/nao-existe", authed(device.token));
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: "not_found" });
	});

	it("treats an upper-case table id as the same table (no empty alias object)", async () => {
		const { gm, tableId } = await createGmTable();
		const upper = tableId.toUpperCase();
		const response = await call(`/api/tables/${upper}/snapshot`, authed(gm.token));
		expect(response.status).toBe(200);
		expect((await response.json<{ table: { id: string } }>()).table.id).toBe(tableId);
		expect(await schemaOf(upper)).toEqual([]);
	});

	it("rate-limits WebSocket upgrades per IP", async () => {
		const ip = nextIp();
		const tableId = crypto.randomUUID();
		const statuses: number[] = [];
		for (let i = 0; i < 31; i++) {
			const response = await call(`/api/tables/${tableId}/ws?t=x`, {
				headers: { Upgrade: "websocket", "cf-connecting-ip": ip },
			});
			statuses.push(response.status);
		}
		expect(statuses.slice(0, 30).every((status) => status === 401)).toBe(true);
		expect(statuses[30]).toBe(429);
	});
});
