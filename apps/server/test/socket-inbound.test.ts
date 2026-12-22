import { describe, expect, it } from "vitest";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { TableRoom } from "../src/rooms/TableRoom";
import { cmdId, connect, seatIdOf, snapshotOf, tableWith, waitFor, type Client } from "./helpers";

/** The close frame the room sends, once it arrives. */
function closeOf({ ws }: Client): { current: CloseEvent | null } {
	const seen: { current: CloseEvent | null } = { current: null };
	ws.addEventListener("close", (event) => {
		seen.current = event;
	});
	return seen;
}

/** Every row of every table of the room, to prove that a frame wrote nothing. */
function storedRows(tableId: string): Promise<string> {
	return runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) => {
		const names = state.storage.sql
			.exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
			.toArray()
			.map((row) => row.name)
			.filter((name) => !name.startsWith("_cf"));
		return JSON.stringify(
			names.map((name) => [name, state.storage.sql.exec(`SELECT * FROM ${name}`).toArray()]),
		);
	});
}

async function threePongs(client: Client): Promise<void> {
	const before = client.texts.length;
	for (let i = 1; i <= 3; i++) {
		client.ws.send("ping");
		await waitFor(() => client.texts.length === before + i);
	}
	expect(client.texts.slice(before)).toEqual(["pong", "pong", "pong"]);
}

describe("frames from a client (IN-03, Phase 2 D-28)", () => {
	const command = JSON.stringify({
		channel: "story",
		type: "narration",
		text: "pelo socket",
		to: [],
		clientCmdId: cmdId(),
	});
	const FRAMES: [string, string | ArrayBuffer][] = [
		["text", "hello"],
		["a JSON command", command],
		["binary data", new Uint8Array([112, 105, 110, 103]).buffer],
		["an empty frame", ""],
		["'ping' with a space", "ping "],
	];

	it.each(FRAMES)("%s closes the socket with 1008 and stores nothing", async (_name, frame) => {
		const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
		const ana = await connect(players[0]!.token, tableId);
		const other = await connect(gm.token, tableId);
		const closed = closeOf(ana);
		const before = await storedRows(tableId);

		ana.ws.send(frame);
		await waitFor(() => closed.current !== null);
		expect(closed.current!.code).toBe(1008);
		expect(await storedRows(tableId)).toBe(before);

		// Only that socket: the GM's is still open, and it hears that Ana left.
		const gmSeat = await seatIdOf(gm.token, tableId);
		const online = () => {
			const last = other.messages.filter((m) => m.type === "presence").at(-1);
			return last?.type === "presence" ? last.online : [];
		};
		await waitFor(() => online().length === 1);
		expect(online()).toEqual([gmSeat]);
		await threePongs(other);
		other.ws.close(1000, "done");
	});

	it("'ping' gets 'pong' three times in a row and the socket stays open", async () => {
		const { gm, tableId } = await tableWith([]);
		const client = await connect(gm.token, tableId);
		const closed = closeOf(client);
		await threePongs(client);
		expect(closed.current).toBeNull();
		client.ws.close(1000, "done");
	});

	it("also while the room hibernates (Assumption A1), and another frame still closes it", async () => {
		const { gm, tableId } = await tableWith([]);
		const room = env.TABLE_ROOM.getByName(tableId);
		const client = await connect(gm.token, tableId);
		const closed = closeOf(client);
		await evictDurableObject(room);
		await threePongs(client);
		expect(closed.current).toBeNull();
		// The pongs came without waking the room: there is still no instance to evict.
		await expect(evictDurableObject(room)).rejects.toThrow("not currently running");

		client.ws.send("hello");
		await waitFor(() => closed.current !== null);
		expect(closed.current!.code).toBe(1008);
		expect((await snapshotOf(gm.token, tableId)).headSeq).toBe(1);
	});
});
