import { describe, expect, it } from "vitest";
import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { PRESENCE_STALE_MS, type ServerMessage, type Snapshot } from "@rpg/core";
import type { SocketAttachment, TableRoom } from "../src/rooms/TableRoom";
import {
	authed,
	call,
	connect,
	createDevice,
	createGmTable,
	createInvite,
	joinWith,
	sleep,
	visibleEvents,
	waitFor,
	type Client,
	type CreatedDevice,
} from "./helpers";

async function snapshotOf(token: string, tableId: string): Promise<Snapshot> {
	const response = await call(`/api/tables/${tableId}/snapshot`, authed(token));
	expect(response.status).toBe(200);
	return response.json<Snapshot>();
}

async function tableWithPlayer(): Promise<{
	gm: CreatedDevice;
	player: CreatedDevice;
	tableId: string;
	gmSeat: string;
	playerSeat: string;
}> {
	const { gm, tableId } = await createGmTable();
	const { code } = await createInvite(gm.token, tableId);
	const player = await createDevice("Ana");
	expect((await joinWith(player.token, code)).status).toBe(200);
	const gmSeat = (await snapshotOf(gm.token, tableId)).mySeatId;
	const playerSeat = (await snapshotOf(player.token, tableId)).mySeatId;
	return { gm, player, tableId, gmSeat, playerSeat };
}

const presences = (client: Client) =>
	client.messages.filter(
		(m): m is Extract<ServerMessage, { type: "presence" }> => m.type === "presence",
	);
const lastOnline = (client: Client) => presences(client).at(-1)?.online;
const sameSet = (a: string[] | undefined, b: string[]) =>
	a !== undefined && a.length === b.length && [...b].sort().every((id, i) => a[i] === id);

describe("presence (D-14, ACCS-07)", () => {
	it("pushes who is online to every socket of the table as sockets open and close", async () => {
		const { gm, player, tableId, gmSeat, playerSeat } = await tableWithPlayer();

		const gmSocket = await connect(gm.token, tableId);
		await waitFor(() => sameSet(lastOnline(gmSocket), [gmSeat]));

		const playerSocket = await connect(player.token, tableId);
		await waitFor(() => sameSet(lastOnline(gmSocket), [gmSeat, playerSeat]));
		await waitFor(() => sameSet(lastOnline(playerSocket), [gmSeat, playerSeat]));

		playerSocket.ws.close(1000, "leave");
		await waitFor(() => sameSet(lastOnline(gmSocket), [gmSeat]));

		gmSocket.ws.close(1000, "done");
	});

	it("counts two sockets of the same seat once, and keeps the seat online while one remains", async () => {
		const { gm, player, tableId, gmSeat, playerSeat } = await tableWithPlayer();
		const gmSocket = await connect(gm.token, tableId);
		const first = await connect(player.token, tableId);
		const second = await connect(player.token, tableId);
		await waitFor(() => presences(gmSocket).length >= 3);
		expect(lastOnline(gmSocket)).toEqual([gmSeat, playerSeat].sort());

		first.ws.close(1000, "leave");
		await waitFor(() => presences(gmSocket).length >= 4);
		expect(lastOnline(gmSocket)).toEqual([gmSeat, playerSeat].sort());

		second.ws.close(1000, "leave");
		await waitFor(() => sameSet(lastOnline(gmSocket), [gmSeat]));
		gmSocket.ws.close(1000, "done");
	});

	it("never writes presence to the event log (D-16, T-10-02)", async () => {
		const { gm, player, tableId } = await tableWithPlayer();
		const before = visibleEvents(await snapshotOf(gm.token, tableId)).length;

		const gmSocket = await connect(gm.token, tableId);
		const playerSocket = await connect(player.token, tableId);
		playerSocket.ws.close(1000, "leave");
		const again = await connect(player.token, tableId);
		again.ws.close(1000, "leave");
		await waitFor(() => presences(gmSocket).length >= 5);

		const after = await snapshotOf(gm.token, tableId);
		expect(visibleEvents(after).length).toBe(before);
		expect(gmSocket.messages.some((m) => m.type === "events")).toBe(false);

		// No table in the room's storage holds a presence trace either.
		const tables = await runInDurableObject(
			env.TABLE_ROOM.getByName(tableId),
			async (_room: TableRoom, state) =>
				state.storage.sql
					.exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
					.toArray()
					.map((row) => row.name),
		);
		expect(tables.some((name) => /presence|online/i.test(name))).toBe(false);
		gmSocket.ws.close(1000, "done");
	});

	it("never sends one table's presence to a socket of another table (T-10-01)", async () => {
		const { gm, player, tableId, gmSeat, playerSeat } = await tableWithPlayer();
		const other = await createGmTable("Caio", "Outra Mesa");
		const otherSocket = await connect(other.gm.token, other.tableId);
		const otherSeat = (await snapshotOf(other.gm.token, other.tableId)).mySeatId;

		const gmSocket = await connect(gm.token, tableId);
		const playerSocket = await connect(player.token, tableId);
		await waitFor(() => sameSet(lastOnline(gmSocket), [gmSeat, playerSeat]));
		await sleep(300);

		for (const presence of presences(otherSocket)) {
			expect(presence.online).toEqual([otherSeat]);
		}
		for (const client of [gmSocket, playerSocket, otherSocket]) client.ws.close(1000, "done");
	});

	it("answers the heartbeat 'ping' with 'pong' (auto-response)", async () => {
		const { gm, tableId } = await createGmTable();
		const socket = await connect(gm.token, tableId);
		socket.ws.send("ping");
		await waitFor(() => socket.texts.includes("pong"));
		socket.ws.close(1000, "done");
	});

	it("drops a socket that stopped pinging on the alarm and tells the others (T-10-03)", async () => {
		const { gm, player, tableId, gmSeat, playerSeat } = await tableWithPlayer();
		const gmSocket = await connect(gm.token, tableId);
		const playerSocket = await connect(player.token, tableId);
		await waitFor(() => sameSet(lastOnline(gmSocket), [gmSeat, playerSeat]));
		let playerClosed = false;
		playerSocket.ws.addEventListener("close", () => {
			playerClosed = true;
		});

		const stub = env.TABLE_ROOM.getByName(tableId);
		// The player's laptop "slept": its socket's last sign of life is older than the limit.
		await runInDurableObject(stub, async (_room: TableRoom, state) => {
			for (const ws of state.getWebSockets(playerSeat)) {
				const attachment = ws.deserializeAttachment() as SocketAttachment;
				ws.serializeAttachment({
					...attachment,
					connectedAt: Date.now() - PRESENCE_STALE_MS - 1000,
				} satisfies SocketAttachment);
			}
			expect(await state.storage.getAlarm()).not.toBeNull();
		});

		expect(await runDurableObjectAlarm(stub)).toBe(true);
		await waitFor(() => sameSet(lastOnline(gmSocket), [gmSeat]));
		await waitFor(() => playerClosed);

		// Sockets remain (the GM's), so the sweep is scheduled again.
		const rescheduled = await runInDurableObject(stub, (_room: TableRoom, state) =>
			state.storage.getAlarm(),
		);
		expect(rescheduled).not.toBeNull();
		gmSocket.ws.close(1000, "done");
	});

	it("reschedules the sweep for the moment the oldest fresh socket turns stale (T-10-03)", async () => {
		const { gm, tableId } = await createGmTable();
		const socket = await connect(gm.token, tableId);
		const stub = env.TABLE_ROOM.getByName(tableId);
		// The only socket never pinged and connected 100 s ago: still fresh under the 150 s limit.
		const connectedAt = await runInDurableObject(stub, (_room: TableRoom, state) => {
			const c = Date.now() - 100_000;
			for (const ws of state.getWebSockets()) {
				const attachment = ws.deserializeAttachment() as SocketAttachment;
				ws.serializeAttachment({ ...attachment, connectedAt: c } satisfies SocketAttachment);
			}
			return c;
		});

		expect(await runDurableObjectAlarm(stub)).toBe(true);
		const alarm = await runInDurableObject(stub, (_room: TableRoom, state) =>
			state.storage.getAlarm(),
		);
		expect(alarm).toBe(connectedAt + PRESENCE_STALE_MS + 1);
		socket.ws.close(1000, "done");
	});

	it("does not reschedule the sweep once the table has no sockets", async () => {
		const { gm, tableId } = await createGmTable();
		const socket = await connect(gm.token, tableId);
		const stub = env.TABLE_ROOM.getByName(tableId);
		socket.ws.close(1000, "done");
		// Wait until the room has seen the close.
		const start = Date.now();
		while (
			(await runInDurableObject(stub, (_room: TableRoom, state) => state.getWebSockets().length)) >
				0 &&
			Date.now() - start < 2000
		) {
			await sleep(20);
		}

		expect(await runDurableObjectAlarm(stub)).toBe(true);
		const alarm = await runInDurableObject(stub, (_room: TableRoom, state) =>
			state.storage.getAlarm(),
		);
		expect(alarm).toBeNull();
	});
});
