import { describe, expect, it } from "vitest";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { PROTOCOL_VERSION, type ServerMessage, type StoredEvent, type TableEvent } from "@rpg/core";
import type { SocketAttachment, TableRoom } from "../src/rooms/TableRoom";
import {
	authed,
	call,
	connect,
	createDevice,
	createGmTable,
	createInvite,
	createTable,
	getTicket,
	joinWith,
	json,
	openChapter,
	postConversation,
	postStory,
	seatIdOf,
	sleep,
	storyMessage,
	tableWith,
	ticketFor,
	upgrade,
	waitFor,
	type Client,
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
		authed(token, json(storyMessage("narration", text))),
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
		const { event } = await response.json<{ event: { seq: number } }>();

		const isNarration = (m: ServerMessage) =>
			m.type === "events" && m.events.some((e) => e.seq === event.seq && e.type === "message");
		await waitFor(() => gmSocket.messages.some(isNarration));
		await waitFor(() => playerSocket.messages.some(isNarration));
		const received = playerSocket.messages.find(isNarration);
		expect(received).toMatchObject({ v: PROTOCOL_VERSION, type: "events" });

		await sleep(500);
		// The other table's socket only ever hears about its own table (its own presence).
		expect(otherSocket.messages.filter((m) => m.type !== "presence")).toEqual([]);

		for (const client of [gmSocket, playerSocket, otherSocket]) client.ws.close(1000, "done");
	});

	it("a message of three blocks is exactly one frame on each socket, whole and in order (FEED-10)", async () => {
		const { gm, players, tableId } = await tableWith(["Ana", "Bia"], { chapter: true });
		const [ana, bia] = players as [CreatedDevice, CreatedDevice];
		const sockets = [
			await connect(gm.token, tableId),
			await connect(ana.token, tableId),
			await connect(bia.token, tableId),
		];
		const fromAna = [
			{ type: "action", text: "Aceno." },
			{ type: "speech", text: "Oi, tem alguém?" },
			{ type: "action", text: "Entro." },
		];
		const fromBia = [
			{ type: "speech", text: "Cuidado!" },
			{ type: "action", text: "Puxo a Ana." },
		];
		// At the same time: neither lands inside the other.
		const answers = await Promise.all([
			postStory(ana.token, tableId, { blocks: fromAna }),
			postStory(bia.token, tableId, { blocks: fromBia }),
		]);
		expect(answers.map((answer) => answer.status)).toEqual([201, 201]);

		for (const { messages } of sockets) {
			const frames = () => messages.flatMap((m) => (m.type === "events" ? [m.events] : []));
			await waitFor(() => frames().length >= 2);
			await sleep(100);
			expect(frames()).toHaveLength(2);
			const received = frames().map((events) => events.map((event) => event.blocks));
			expect(received).toContainEqual([fromAna]);
			expect(received).toContainEqual([fromBia]);
		}
		for (const { ws } of sockets) ws.close(1000, "done");
	});

	it("an answer reaches every socket with the excerpt, and never the bare reference (FEED-11)", async () => {
		const { gm, players, tableId } = await tableWith(["Ana", "Bia"], { chapter: true });
		const [ana, bia] = players as [CreatedDevice, CreatedDevice];
		const sockets = [
			await connect(gm.token, tableId),
			await connect(ana.token, tableId),
			await connect(bia.token, tableId),
		];
		const anaSeat = await seatIdOf(ana.token, tableId);
		const eventOf = async (answer: Promise<Response>) => {
			const response = await answer;
			expect(response.status).toBe(201);
			return (await response.json<{ event: TableEvent }>()).event;
		};
		const door = [
			{ type: "action", text: "Encosto a mão na porta." },
			{ type: "speech", text: "Tem alguém aí?" },
		];
		for (const [original, answer, excerpt] of [
			[
				postStory(ana.token, tableId, { blocks: door }),
				(replyTo: number) =>
					postStory(gm.token, tableId, { type: "narration", text: "Um rangido.", replyTo }),
				"Encosto a mão na porta. “Tem alguém aí?”",
			],
			[
				postConversation(ana.token, tableId, { text: "Vocês voltam?" }),
				(replyTo: number) => postConversation(bia.token, tableId, { text: "Já!", replyTo }),
				"Vocês voltam?",
			],
		] as const) {
			const { seq } = await eventOf(original);
			const posted = await eventOf(answer(seq));
			expect(posted.reply).toEqual({ seq, seatId: anaSeat, excerpt, textSeq: seq });
			for (const { messages } of sockets) {
				const received = () =>
					messages
						.flatMap((m) => (m.type === "events" ? m.events : []))
						.find((event) => event.seq === posted.seq);
				await waitFor(() => received() !== undefined);
				expect(received()).toEqual(posted);
			}
		}
		for (const { ws, rawFrames } of sockets) {
			expect(rawFrames.join()).not.toMatch(/replyTo|reply_to_seq/);
			ws.close(1000, "done");
		}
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
				(m) => m.type === "seats" && m.seats.items.some((s) => s.displayName === "Ana"),
			),
		);
		gmSocket.ws.close(1000, "done");
	});
});

/** Hands the room an event to send (the whole command path is in leak.test.ts). */
function fanOut(tableId: string, event: StoredEvent): Promise<void> {
	return runInDurableObject(env.TABLE_ROOM.getByName(tableId), (room: TableRoom) => {
		(room as unknown as { fanOutEvents(events: StoredEvent[]): void }).fanOutEvents([event]);
	});
}

describe("WebSocket fan-out per seat (ACCS-06, Phase 2 D-25)", () => {
	const secret = (seatId: string, to: string[]): StoredEvent => ({
		seq: 999,
		type: "message",
		seatId,
		blocks: [{ type: "speech", text: "segredo" }],
		createdAt: 1,
		chapterNumber: 1,
		audience: { kind: "whisper", to },
		targetSeq: null,
		replyTo: null,
	});
	const gotEvents = (client: Client) => client.messages.some((m) => m.type === "events");

	it("sends a whisper to the author, the recipient and the GM, and no frame to a third player", async () => {
		const { gm, players, tableId } = await tableWith(["Ana", "Bia", "Caio"], { chapter: true });
		const [ana, bia, caio] = players;
		const sockets = {
			gm: await connect(gm.token, tableId),
			ana: await connect(ana!.token, tableId),
			bia: await connect(bia!.token, tableId),
			caio: await connect(caio!.token, tableId),
		};
		const anaSeat = await seatIdOf(ana!.token, tableId);
		await fanOut(tableId, secret(anaSeat, [await seatIdOf(bia!.token, tableId)]));

		await waitFor(() => [sockets.gm, sockets.ana, sockets.bia].every(gotEvents));
		await sleep(200);
		expect(gotEvents(sockets.caio)).toBe(false);
		for (const client of Object.values(sockets)) client.ws.close(1000, "done");
	});

	it("sends nothing to a seat that became inactive (T-02-02-04)", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
		const gmSocket = await connect(gm.token, tableId);
		const anaSocket = await connect(players[0]!.token, tableId);
		await runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) => {
			state.storage.sql.exec("UPDATE seats SET status = 'inactive' WHERE role = 'player'");
		});
		expect((await postNarration(gm.token, tableId, "Só para quem está.")).status).toBe(201);
		await waitFor(() => gotEvents(gmSocket));
		await sleep(200);
		expect(gotEvents(anaSocket)).toBe(false);
		for (const client of [gmSocket, anaSocket]) client.ws.close(1000, "done");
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
		const response = await call(`/api/tables/${tableId}/ws?v=${PROTOCOL_VERSION}&t=${ticket}`, {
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

describe("a page of another version (T-02.1-02-01, T-02.1-02-05)", () => {
	/** The seat and version of every socket the room still has open. */
	const openSockets = (tableId: string) =>
		runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) =>
			state
				.getWebSockets()
				.filter((ws) => ws.readyState === WebSocket.OPEN)
				.map((ws) => ws.deserializeAttachment() as SocketAttachment),
		);

	it("closes with 1012, on the first wake, the sockets of another version and no other", async () => {
		const { gm, players, tableId } = await tableWith(["Ana", "Bia"], { chapter: true });
		const [ana, bia] = players as [CreatedDevice, CreatedDevice];
		const current = await connect(gm.token, tableId);
		const withoutVersion = await connect(ana.token, tableId);
		const ofVersion2 = await connect(bia.token, tableId);
		const anaSeat = await seatIdOf(ana.token, tableId);
		const biaSeat = await seatIdOf(bia.token, tableId);

		const room = env.TABLE_ROOM.getByName(tableId);
		await runInDurableObject(room, (_room: TableRoom, state) => {
			// What the room of before wrote on its sockets.
			state.getWebSockets(anaSeat)[0]!.serializeAttachment({ seatId: anaSeat, connectedAt: 1 });
			state
				.getWebSockets(biaSeat)[0]!
				.serializeAttachment({ seatId: biaSeat, connectedAt: Date.now(), protocol: 2 });
		});
		await evictDurableObject(room);
		expect(withoutVersion.closed).toEqual([]);

		expect((await postNarration(gm.token, tableId, "A porta range.")).status).toBe(201);
		await waitFor(() => [withoutVersion, ofVersion2].every(({ closed }) => closed.length > 0));
		expect(withoutVersion.closed).toEqual([1012]);
		expect(ofVersion2.closed).toEqual([1012]);
		await waitFor(() => current.messages.some((m) => m.type === "events"));
		expect(current.closed).toEqual([]);
		// The message was not sent to a page that could not read it.
		for (const { messages } of [withoutVersion, ofVersion2]) {
			expect(messages.some((m) => m.type === "events")).toBe(false);
		}

		// The next wake finds nothing to close.
		await evictDurableObject(room);
		expect((await postNarration(gm.token, tableId, "E para.")).status).toBe(201);
		await waitFor(() => current.messages.filter((m) => m.type === "events").length === 2);
		expect(current.closed).toEqual([]);
		current.ws.close(1000, "done");
	});

	it("opens no socket for the page of before, and refuses it like a wrong ticket", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"]);
		const gmSocket = await connect(gm.token, tableId);
		const before = await openSockets(tableId);
		expect(before).toHaveLength(1);
		const frames = [...gmSocket.rawFrames];
		const ticket = await getTicket(players[0]!.token, tableId);

		const unknown = await upgrade(tableId, "not-a-ticket");
		expect(unknown.status).toBe(401);
		const wrongTicket = await unknown.text();
		expect(wrongTicket).toBe('{"error":"ticket_invalid"}');
		for (const version of [null, 2, "nova", "", `${PROTOCOL_VERSION}.0`]) {
			const refused = await upgrade(tableId, ticket, version);
			expect(refused.status, `version ${version}`).toBe(401);
			expect(await refused.text(), `version ${version}`).toBe(wrongTicket);
		}
		// Neither does the refusal tell whether the table exists.
		const nowhere = await upgrade(crypto.randomUUID(), ticket, 2);
		expect([nowhere.status, await nowhere.text()]).toEqual([401, wrongTicket]);

		await sleep(100);
		expect(await openSockets(tableId)).toEqual(before);
		expect(gmSocket.rawFrames).toEqual(frames);

		// The same ticket is still good: the version was the reason, and the refusal did not spend it.
		const accepted = await upgrade(tableId, ticket);
		expect(accepted.status).toBe(101);
		accepted.webSocket!.accept();
		expect((await openSockets(tableId)).map(({ protocol }) => protocol)).toEqual([
			PROTOCOL_VERSION,
			PROTOCOL_VERSION,
		]);
		for (const ws of [gmSocket.ws, accepted.webSocket!]) ws.close(1000, "done");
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
			authed(gm.token, json(storyMessage("narration", "Ainda posso narrar"))),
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
