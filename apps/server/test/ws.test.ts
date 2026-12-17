import { describe, expect, it } from "vitest";
import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { ServerMessage } from "@rpg/core";
import type { TableRoom } from "../src/rooms/TableRoom";
import {
	authed,
	call,
	cmdId,
	createDevice,
	createGmTable,
	createInvite,
	joinWith,
	json,
	type CreatedDevice,
} from "./helpers";

async function ticketFor(token: string, tableId: string): Promise<Response> {
	return call(`/api/tables/${tableId}/ws-ticket`, authed(token, { method: "POST" }));
}

async function getTicket(token: string, tableId: string): Promise<string> {
	const response = await ticketFor(token, tableId);
	expect(response.status).toBe(200);
	return (await response.json<{ ticket: string }>()).ticket;
}

function upgrade(tableId: string, ticket: string): Promise<Response> {
	return call(`/api/tables/${tableId}/ws?t=${encodeURIComponent(ticket)}`, {
		headers: { Upgrade: "websocket" },
	});
}

/** An accepted client socket plus every message it has received so far. */
type Client = { ws: WebSocket; messages: ServerMessage[] };

async function connect(token: string, tableId: string): Promise<Client> {
	const response = await upgrade(tableId, await getTicket(token, tableId));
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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function tableWithPlayer(): Promise<{
	gm: CreatedDevice;
	player: CreatedDevice;
	tableId: string;
}> {
	const { gm, tableId } = await createGmTable();
	const { code } = await createInvite(gm.token, tableId);
	const player = await createDevice("Ana");
	expect((await joinWith(player.token, code)).status).toBe(200);
	return { gm, player, tableId };
}

function postNarration(token: string, tableId: string, text: string): Promise<Response> {
	return call(
		`/api/tables/${tableId}/messages`,
		authed(token, json({ type: "narration", text, clientCmdId: cmdId() })),
	);
}

describe("WebSocket fan-out (FEED-07)", () => {
	it("delivers a GM narration to every socket of the table, and nothing to another table", async () => {
		const { gm, player, tableId } = await tableWithPlayer();
		const other = await createGmTable("Caio", "Outra Mesa");

		const gmSocket = await connect(gm.token, tableId);
		const playerSocket = await connect(player.token, tableId);
		const otherSocket = await connect(other.gm.token, other.tableId);

		const response = await postNarration(gm.token, tableId, "A porta range.");
		expect(response.status).toBe(201);
		const { event } = await response.json<{ event: { seq: number; body: string } }>();

		const isNarration = (m: ServerMessage) =>
			m.type === "events" && m.events.some((e) => e.seq === event.seq && e.type === "narration");
		await waitFor(() => gmSocket.messages.some(isNarration));
		await waitFor(() => playerSocket.messages.some(isNarration));
		const received = playerSocket.messages.find(isNarration);
		expect(received).toMatchObject({ v: 1, type: "events" });

		await sleep(500);
		expect(otherSocket.messages).toEqual([]);

		for (const client of [gmSocket, playerSocket, otherSocket]) client.ws.close(1000, "done");
	});

	it("tells the sockets already open when a player joins (member.joined + seats)", async () => {
		const { gm, tableId } = await createGmTable();
		const gmSocket = await connect(gm.token, tableId);
		const { code } = await createInvite(gm.token, tableId);
		const ana = await createDevice("Ana");
		expect((await joinWith(ana.token, code)).status).toBe(200);

		await waitFor(() =>
			gmSocket.messages.some(
				(m) => m.type === "events" && m.events.some((e) => e.type === "member.joined"),
			),
		);
		await waitFor(() =>
			gmSocket.messages.some(
				(m) => m.type === "seats" && m.seats.some((s) => s.displayName === "Ana"),
			),
		);
		gmSocket.ws.close(1000, "done");
	});
});

describe("WebSocket tickets (T-06-02, T-06-03)", () => {
	it("refuses a reused ticket with 401 ticket_invalid", async () => {
		const { gm, tableId } = await createGmTable();
		const ticket = await getTicket(gm.token, tableId);

		const first = await upgrade(tableId, ticket);
		expect(first.status).toBe(101);
		first.webSocket!.accept();

		const second = await upgrade(tableId, ticket);
		expect(second.status).toBe(401);
		expect(await second.json()).toEqual({ error: "ticket_invalid" });
		first.webSocket!.close(1000, "done");
	});

	it("refuses a ticket older than 60 s and an unknown ticket", async () => {
		const { gm, tableId } = await createGmTable();
		const ticket = await getTicket(gm.token, tableId);
		await runInDurableObject(env.TABLE_ROOM.getByName(tableId), async (_room: TableRoom, state) => {
			state.storage.sql.exec("UPDATE ws_tickets SET expires_at = ?", Date.now() - 1);
		});

		expect((await upgrade(tableId, ticket)).status).toBe(401);
		expect((await upgrade(tableId, "not-a-ticket")).status).toBe(401);
	});

	it("issues a 32-byte base64url ticket and stores it for 60 s", async () => {
		const { gm, tableId } = await createGmTable();
		const before = Date.now();
		const ticket = await getTicket(gm.token, tableId);
		expect(ticket).toMatch(/^[A-Za-z0-9_-]{43}$/);

		const expiresAt = await runInDurableObject(
			env.TABLE_ROOM.getByName(tableId),
			async (_room: TableRoom, state) =>
				state.storage.sql
					.exec<{ expires_at: number }>(
						"SELECT expires_at FROM ws_tickets WHERE ticket = ?",
						ticket,
					)
					.one().expires_at,
		);
		expect(expiresAt).toBeGreaterThanOrEqual(before + 60000);
		expect(expiresAt).toBeLessThanOrEqual(Date.now() + 60000);
	});

	it("answers 404 not_member when a device outside the table asks for a ticket", async () => {
		const { tableId } = await createGmTable();
		const stranger = await createDevice("Estranho");
		const response = await ticketFor(stranger.token, tableId);
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: "not_member" });
	});

	it("requires the Bearer token for a ticket and never accepts it in the URL", async () => {
		const { gm, tableId } = await createGmTable();
		expect((await call(`/api/tables/${tableId}/ws-ticket`, { method: "POST" })).status).toBe(401);
		expect((await upgrade(tableId, gm.token)).status).toBe(401);
	});

	it("accepts the upgrade from the installed app's origin (CORS middleware on the 101)", async () => {
		const { gm, tableId } = await createGmTable();
		const ticket = await getTicket(gm.token, tableId);
		const response = await call(`/api/tables/${tableId}/ws?t=${ticket}`, {
			headers: { Upgrade: "websocket", Origin: "http://tauri.localhost" },
		});
		expect(response.status).toBe(101);
		response.webSocket!.accept();
		response.webSocket!.close(1000, "done");
	});

	it("answers 426 without an Upgrade: websocket header", async () => {
		const { gm, tableId } = await createGmTable();
		const ticket = await getTicket(gm.token, tableId);
		const response = await call(`/api/tables/${tableId}/ws?t=${ticket}`);
		expect(response.status).toBe(426);
	});
});
