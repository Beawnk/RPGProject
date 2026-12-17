import { describe, expect, it } from "vitest";
import type { MyTables, ServerMessage, Snapshot } from "@rpg/core";
import {
	authed,
	call,
	createDevice,
	createGmTable,
	createInvite,
	createTable,
	joinWith,
	type CreatedDevice,
} from "./helpers";

function myTables(token: string): Promise<Response> {
	return call("/api/me/tables", authed(token));
}

describe("GET /api/me/tables (D-06)", () => {
	it("lists the table the device masters and the one it joined, with the right roles", async () => {
		const { gm: other, tableId: joinedTableId } = await createGmTable("Caio", "Mesa do Caio");
		const { code } = await createInvite(other.token, joinedTableId);

		const bea = await createDevice("Bea");
		const created = await createTable(bea.token, "A Sala Escura");
		expect(created.status).toBe(201);
		const { tableId: ownTableId } = await created.json<{ tableId: string }>();
		expect((await joinWith(bea.token, code)).status).toBe(200);

		const response = await myTables(bea.token);
		expect(response.status).toBe(200);
		const { tables } = await response.json<MyTables>();
		expect(tables).toHaveLength(2);

		const own = tables.find((table) => table.tableId === ownTableId);
		const joined = tables.find((table) => table.tableId === joinedTableId);
		expect(own).toMatchObject({ tableName: "A Sala Escura", role: "gm" });
		expect(joined).toMatchObject({ tableName: "Mesa do Caio", role: "player" });
		expect(typeof own?.joinedAt).toBe("number");
	});

	it("never shows another device's tables (T-08-01)", async () => {
		const { gm } = await createGmTable("Bea", "Só da Bea");
		const stranger = await createDevice("Dani");

		const mine = await (await myTables(gm.token)).json<MyTables>();
		expect(mine.tables).toHaveLength(1);

		const response = await myTables(stranger.token);
		expect(response.status).toBe(200);
		expect(await response.json<MyTables>()).toEqual({ tables: [] });
	});

	it("answers 401 without a device token", async () => {
		const response = await call("/api/me/tables");
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: "unauthorized" });
	});
});

function rename(token: string | null, body: unknown): Promise<Response> {
	const init: RequestInit = {
		method: "PATCH",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	};
	return call("/api/devices/me", token ? authed(token, init) : init);
}

async function snapshotOf(token: string, tableId: string): Promise<Snapshot> {
	const response = await call(`/api/tables/${tableId}/snapshot`, authed(token));
	expect(response.status).toBe(200);
	return response.json<Snapshot>();
}

/** The seat of `device` at the table, as the table's snapshot shows it. */
async function seatNameOf(viewer: CreatedDevice, tableId: string): Promise<string | undefined> {
	const snapshot = await snapshotOf(viewer.token, tableId);
	return snapshot.seats.find((seat) => seat.id === snapshot.mySeatId)?.displayName;
}

/** An accepted client socket of the table plus every message it received (plan 01-06 pattern). */
async function connect(
	token: string,
	tableId: string,
): Promise<{ ws: WebSocket; messages: ServerMessage[] }> {
	const ticketResponse = await call(
		`/api/tables/${tableId}/ws-ticket`,
		authed(token, { method: "POST" }),
	);
	const { ticket } = await ticketResponse.json<{ ticket: string }>();
	const response = await call(`/api/tables/${tableId}/ws?t=${encodeURIComponent(ticket)}`, {
		headers: { Upgrade: "websocket" },
	});
	expect(response.status).toBe(101);
	const ws = response.webSocket!;
	ws.accept();
	const messages: ServerMessage[] = [];
	ws.addEventListener("message", (event) => {
		messages.push(JSON.parse(event.data as string) as ServerMessage);
	});
	return { ws, messages };
}

async function waitFor(check: () => boolean, ms = 2000): Promise<void> {
	const start = Date.now();
	while (!check()) {
		if (Date.now() - start > ms) throw new Error("timed out waiting for a socket message");
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
}

describe("PATCH /api/devices/me (D-04)", () => {
	it("renames the device in every table, including messages already sent", async () => {
		const { gm: caio, tableId: joinedTableId } = await createGmTable("Caio", "Mesa do Caio");
		const { code } = await createInvite(caio.token, joinedTableId);
		const { gm: bea, tableId: ownTableId } = await createGmTable("Bea", "A Sala Escura");
		expect((await joinWith(bea.token, code)).status).toBe(200);

		const response = await rename(bea.token, { displayName: "  Bia " });
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ deviceId: bea.deviceId, displayName: "Bia" });

		expect(await seatNameOf(bea, ownTableId)).toBe("Bia");
		expect(await seatNameOf(bea, joinedTableId)).toBe("Bia");

		// Events keep the seat id: the "criou a mesa" line now resolves to the new name.
		const own = await snapshotOf(bea.token, ownTableId);
		const created = own.events.find((event) => event.type === "table.created");
		expect(own.seats.find((seat) => seat.id === created?.seatId)?.displayName).toBe("Bia");

		// The other participant sees it too, and the next auth reads the new name.
		const caioView = await snapshotOf(caio.token, joinedTableId);
		expect(caioView.seats.map((seat) => seat.displayName)).toContain("Bia");
		const me = await call("/api/devices/me", authed(bea.token));
		expect(await me.json()).toEqual({ deviceId: bea.deviceId, displayName: "Bia" });
	});

	it("sends the updated seat list to the sockets connected to the device's tables", async () => {
		const { gm, tableId } = await createGmTable("Bea", "A Sala Escura");
		const { code } = await createInvite(gm.token, tableId);
		const ana = await createDevice("Ana");
		expect((await joinWith(ana.token, code)).status).toBe(200);
		const gmSocket = await connect(gm.token, tableId);

		expect((await rename(ana.token, { displayName: "Aninha" })).status).toBe(200);

		await waitFor(() =>
			gmSocket.messages.some(
				(message) =>
					message.type === "seats" && message.seats.some((seat) => seat.displayName === "Aninha"),
			),
		);
		gmSocket.ws.close();
	});

	it("rejects an empty name and extra keys with invalid_input (T-08-03)", async () => {
		const device = await createDevice("Bea");

		const empty = await rename(device.token, { displayName: "   " });
		expect(empty.status).toBe(400);
		expect(await empty.json()).toEqual({ error: "invalid_input" });

		const extra = await rename(device.token, { displayName: "Bia", deviceId: "other" });
		expect(extra.status).toBe(400);
		expect(await extra.json()).toEqual({ error: "invalid_input" });

		const me = await call("/api/devices/me", authed(device.token));
		expect(await me.json()).toMatchObject({ displayName: "Bea" });
	});

	it("answers 401 without a device token", async () => {
		const response = await rename(null, { displayName: "Bia" });
		expect(response.status).toBe(401);
	});
});
