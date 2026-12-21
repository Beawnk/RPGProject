import { describe, expect, it } from "vitest";
import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { ServerMessage } from "@rpg/core";
import type { TableRoom } from "../src/rooms/TableRoom";
import {
	authed,
	call,
	cmdId,
	connect,
	createDevice,
	createGmTable,
	createInvite,
	createTable,
	getTicket,
	joinWith,
	json,
	openChapter,
	sleep,
	tableWith,
	ticketFor,
	upgrade,
	waitFor,
	type CreatedDevice,
} from "./helpers";

/** GM plus the player "Ana", with Sessão 1 open (story messages need an open chapter). */
async function tableWithPlayer(): Promise<{
	gm: CreatedDevice;
	player: CreatedDevice;
	tableId: string;
}> {
	const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
	return { gm, player: players[0]!, tableId };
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
		// The other table's socket only ever hears about its own table (its own presence).
		expect(otherSocket.messages.filter((m) => m.type !== "presence")).toEqual([]);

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

describe("authenticated writes — rate limit (WR-01)", () => {
	it("answers 429 to the 61st write in 60 s from one device, without touching the message budget", async () => {
		const { gm, tableId } = await createGmTable();
		// Opening Sessão 1 (so the narration below is accepted) is a write too.
		expect((await openChapter(gm.token, tableId)).status).toBe(201);
		// createGmTable and openChapter already spent two writes.
		for (let i = 1; i <= 58; i++) {
			expect((await ticketFor(gm.token, tableId)).status).toBe(200);
		}
		const blocked = await ticketFor(gm.token, tableId);
		expect(blocked.status).toBe(429);
		expect(await blocked.json()).toEqual({ error: "rate_limited" });

		const message = await call(
			`/api/tables/${tableId}/messages`,
			authed(
				gm.token,
				json({ type: "narration", text: "Ainda posso narrar", clientCmdId: cmdId() }),
			),
		);
		expect(message.status).toBe(201);
	});

	it("limits renames and table creation with the same per-device budget", async () => {
		const { gm } = await createGmTable();
		const statuses: number[] = [];
		for (let i = 0; i < 61; i++) {
			const response = await call(
				"/api/devices/me",
				authed(gm.token, {
					method: "PATCH",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ displayName: `Bea ${i}` }),
				}),
			);
			statuses.push(response.status);
		}
		// createGmTable already spent one write (POST /api/tables).
		expect(statuses.slice(0, 59).every((status) => status === 200)).toBe(true);
		expect(statuses[59]).toBe(429);
		expect((await createTable(gm.token, "Outra mesa")).status).toBe(429);
	});
});
