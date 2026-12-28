import { describe, expect, it } from "vitest";
import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { MAX_PLAYERS, type TableEvent } from "@rpg/core";
import type { TableRoom } from "../src/rooms/TableRoom";
import {
	authed,
	call,
	cmdId,
	createDevice,
	createGmTable,
	json,
	postConversation,
	postStory as post,
	seatIdOf,
	snapshotOf as snapshot,
	tableWith,
	visibleEvents,
	type CreatedDevice,
	textOf,
	storyMessage,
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

/** A GM alone at a table with Sessão 1 open. */
async function gmTable(): Promise<{ gm: CreatedDevice; tableId: string }> {
	const { gm, tableId } = await tableWith([], { chapter: true });
	return { gm, tableId };
}

async function expectError(response: Response, status: number, error: string) {
	expect(response.status).toBe(status);
	expect(await response.json()).toEqual({ error });
}

describe("POST /api/tables/:tableId/messages — roles (FEED-01, FEED-02, D-09)", () => {
	it("lets the GM narrate and refuses action and speech from the GM", async () => {
		const { gm, tableId } = await tableWithPlayer();
		const narration = await post(gm.token, tableId, { type: "narration", text: "A porta range." });
		expect(narration.status).toBe(201);
		const { event } = await narration.json<{ event: TableEvent }>();
		expect(event).toMatchObject({
			type: "message",
			blocks: [{ type: "narration", text: "A porta range." }],
		});

		await expectError(
			await post(gm.token, tableId, { type: "action", text: "x" }),
			403,
			"forbidden",
		);
		await expectError(
			await post(gm.token, tableId, { type: "speech", text: "x" }),
			403,
			"forbidden",
		);
	});

	it("lets a player post action and speech and refuses narration", async () => {
		const { player, tableId } = await tableWithPlayer();
		expect(
			(await post(player.token, tableId, { type: "action", text: "Abro a porta." })).status,
		).toBe(201);
		expect(
			(await post(player.token, tableId, { type: "speech", text: "Quem está aí?" })).status,
		).toBe(201);
		await expectError(
			await post(player.token, tableId, { type: "narration", text: "x" }),
			403,
			"forbidden",
		);
	});

	it("answers 404 not_member for a device outside the table", async () => {
		const { tableId } = await createGmTable();
		const stranger = await createDevice("Estranho");
		await expectError(
			await post(stranger.token, tableId, { type: "action", text: "Oi" }),
			404,
			"not_member",
		);
	});
});

describe("POST /api/tables/:tableId/messages — text (D-12)", () => {
	it("accepts 8,000 code points and refuses 8,001 with invalid_input", async () => {
		const { gm, tableId } = await gmTable();
		expect(
			(await post(gm.token, tableId, { type: "narration", text: "a".repeat(8000) })).status,
		).toBe(201);
		await expectError(
			await post(gm.token, tableId, { type: "narration", text: "a".repeat(8001) }),
			400,
			"invalid_input",
		);
	});

	it("refuses a whitespace-only message", async () => {
		const { gm, tableId } = await gmTable();
		await expectError(
			await post(gm.token, tableId, { type: "narration", text: "   \n  " }),
			400,
			"invalid_input",
		);
	});

	it("stores CRLF as LF", async () => {
		const { gm, tableId } = await gmTable();
		const response = await post(gm.token, tableId, { type: "narration", text: "um\r\ndois" });
		expect(response.status).toBe(201);
		const { event } = await response.json<{ event: TableEvent }>();
		expect(textOf(event)).toBe("um\ndois");
		const stored = visibleEvents(await snapshot(gm.token, tableId)).find(
			(e) => e.seq === event.seq,
		);
		expect(stored?.blocks).toEqual(event.blocks);
	});
});

describe("POST /api/tables/:tableId/messages — idempotency (T-06-07)", () => {
	it("returns the same event for a repeated clientCmdId and stores one row", async () => {
		const { gm, tableId } = await gmTable();
		const clientCmdId = cmdId();
		const first = await post(gm.token, tableId, {
			type: "narration",
			text: "Uma vez.",
			clientCmdId,
		});
		const second = await post(gm.token, tableId, {
			type: "narration",
			text: "Uma vez.",
			clientCmdId,
		});
		expect(first.status).toBe(201);
		expect(second.status).toBe(201);
		const a = (await first.json<{ event: TableEvent }>()).event;
		const b = (await second.json<{ event: TableEvent }>()).event;
		expect(b.seq).toBe(a.seq);

		const copies = visibleEvents(await snapshot(gm.token, tableId)).filter(
			(e) => textOf(e) === "Uma vez.",
		);
		expect(copies).toHaveLength(1);
	});
});

describe("POST /api/tables/:tableId/messages — rate limit (T-06-06)", () => {
	it("answers 429 rate_limited to the 61st message within 60 s from one device", async () => {
		const { gm, tableId } = await gmTable();
		for (let i = 1; i <= 60; i++) {
			const response = await post(gm.token, tableId, { type: "narration", text: `Mensagem ${i}` });
			expect(response.status).toBe(201);
		}
		await expectError(
			await post(gm.token, tableId, { type: "narration", text: "Mensagem 61" }),
			429,
			"rate_limited",
		);
	});
});

describe("request body size (WR-03)", () => {
	/** Valid JSON for a valid command, padded with whitespace: only the size limit can refuse it. */
	const padded = (body: object) => JSON.stringify(body).replace(/}$/, `${" ".repeat(70_000)}}`);

	it("refuses a message body over 64 KiB with 400 invalid_input, before the room sees it", async () => {
		const { gm, tableId } = await gmTable();
		const body = padded(storyMessage("narration", "Olá"));
		const response = await call(
			`/api/tables/${tableId}/messages`,
			authed(gm.token, { method: "POST", headers: { "Content-Type": "application/json" }, body }),
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: "invalid_input" });
		// table.created only (chapter.opened is never in a page): the message never reached the room.
		expect(visibleEvents(await snapshot(gm.token, tableId))).toHaveLength(1);
	});

	it("refuses an oversized body on the public device route too", async () => {
		const response = await call("/api/devices", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: padded({ displayName: "Bea" }),
		});
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: "invalid_input" });
	});

	it("still accepts a full 8,000-character message", async () => {
		const { gm, tableId } = await gmTable();
		const response = await post(gm.token, tableId, { type: "narration", text: "é".repeat(8000) });
		expect(response.status).toBe(201);
	});
});

describe("POST /api/tables/:tableId/messages — open chapter (Phase 2 D-15)", () => {
	it("refuses a story message with 409 no_open_chapter while no chapter is open", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"]);
		await expectError(
			await post(gm.token, tableId, { type: "narration", text: "Cedo demais." }),
			409,
			"no_open_chapter",
		);
		await expectError(
			await post(players[0]!.token, tableId, { type: "speech", text: "Oi?" }),
			409,
			"no_open_chapter",
		);
	});

	it("stores the open chapter's number on the message", async () => {
		const { gm, tableId } = await gmTable();
		const response = await post(gm.token, tableId, { type: "narration", text: "Na sessão." });
		expect(response.status).toBe(201);
		const { event } = await response.json<{ event: TableEvent }>();
		expect(event.chapterNumber).toBe(1);
	});
});

describe("POST /api/tables/:tableId/messages — recipients (FEED-04, D-01, D-02, D-25)", () => {
	/** GM Bea plus Ana, Bia and Caio, Sessão 1 open, with every seat id. */
	async function whisperTable() {
		const { gm, players, tableId } = await tableWith(["Ana", "Bia", "Caio"], { chapter: true });
		const [ana, bia, caio] = players as [CreatedDevice, CreatedDevice, CreatedDevice];
		return {
			gm,
			ana,
			tableId,
			gmSeat: await seatIdOf(gm.token, tableId),
			anaSeat: await seatIdOf(ana.token, tableId),
			biaSeat: await seatIdOf(bia.token, tableId),
			caioSeat: await seatIdOf(caio.token, tableId),
		};
	}

	const storedMessages = (tableId: string) =>
		runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) =>
			state.storage.sql
				.exec<{ audience: string; recipients: string | null }>(
					"SELECT audience, recipients FROM events WHERE client_cmd_id IS NOT NULL AND type != 'chapter.opened' ORDER BY seq",
				)
				.toArray(),
		);

	it("stores the chosen seats, sorted, and never adds the GM", async () => {
		const { ana, tableId, biaSeat, caioSeat } = await whisperTable();
		const to = [biaSeat, caioSeat].sort();
		const reversed = [...to].reverse();
		const response = await post(ana.token, tableId, { type: "speech", text: "Psiu", to: reversed });
		expect(response.status).toBe(201);
		const { event } = await response.json<{ event: TableEvent }>();
		expect(event.audience).toEqual({ kind: "whisper", to });
		expect(event.chapterNumber).toBe(1);
		expect(await storedMessages(tableId)).toEqual([
			{ audience: "whisper", recipients: JSON.stringify(to) },
		]);
	});

	it("refuses a repeated clientCmdId with another text or other people, and stores nothing (IN-03)", async () => {
		const { gm, tableId, anaSeat, biaSeat } = await whisperTable();
		const clientCmdId = cmdId();
		const send = (text: string, to: string[]) =>
			post(gm.token, tableId, { type: "narration", text, to, clientCmdId });
		expect((await send("Só para Ana.", [anaSeat])).status).toBe(201);
		await expectError(await send("Outro texto.", [anaSeat]), 400, "invalid_input");
		await expectError(await send("Só para Ana.", [biaSeat]), 400, "invalid_input");
		await expectError(await send("Só para Ana.", []), 400, "invalid_input");
		expect(await storedMessages(tableId)).toHaveLength(1);
	});

	it("a retry still gets its whisper back after the recipient left the table", async () => {
		const { gm, tableId, anaSeat } = await whisperTable();
		const body = {
			type: "narration" as const,
			text: "Corra.",
			to: [anaSeat],
			clientCmdId: cmdId(),
		};
		const first = await (await post(gm.token, tableId, body)).json<{ event: TableEvent }>();
		await runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) => {
			state.storage.sql.exec("UPDATE seats SET status = 'inactive' WHERE id = ?", anaSeat);
		});
		const again = await post(gm.token, tableId, body);
		expect(again.status).toBe(201);
		expect((await again.json<{ event: TableEvent }>()).event.seq).toBe(first.event.seq);
	});

	it("an empty list is the whole table, stored without recipients", async () => {
		const { gm, tableId } = await whisperTable();
		const response = await post(gm.token, tableId, { type: "narration", text: "Oi", to: [] });
		expect((await response.json<{ event: TableEvent }>()).event.audience).toEqual({
			kind: "table",
		});
		expect(await storedMessages(tableId)).toEqual([{ audience: "table", recipients: null }]);
	});

	it("refuses a post without the field `to`, in both channels (T-02-04-02)", async () => {
		const { gm, tableId } = await whisperTable();
		const send = (body: object) =>
			call(`/api/tables/${tableId}/messages`, authed(gm.token, json({ ...body, to: undefined })));
		const story = storyMessage("narration", "Segredo");
		const conversation = { ...storyMessage("ooc", "Segredo"), channel: "conversation" };
		await expectError(await send(story), 400, "invalid_input");
		await expectError(await send(conversation), 400, "invalid_input");
		expect(await storedMessages(tableId)).toEqual([]);
	});

	it("refuses 7 ids, a repeated id, the author, a seat of another table and an inactive seat, and stores nothing", async () => {
		const { gm, tableId, gmSeat, anaSeat, biaSeat, caioSeat } = await whisperTable();
		const other = await createGmTable("Dora", "Outra Mesa");
		const otherSeat = await seatIdOf(other.gm.token, other.tableId);
		await runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) => {
			state.storage.sql.exec("UPDATE seats SET status = 'inactive' WHERE id = ?", caioSeat);
		});
		const wrong = [
			Array.from({ length: MAX_PLAYERS + 1 }, () => crypto.randomUUID()),
			[anaSeat, anaSeat],
			[anaSeat, anaSeat.toUpperCase()],
			[gmSeat],
			[biaSeat, otherSeat],
			[caioSeat],
		];
		for (const to of wrong) {
			await expectError(
				await post(gm.token, tableId, { type: "narration", text: "Segredo", to }),
				400,
				"invalid_input",
			);
			await expectError(
				await postConversation(gm.token, tableId, { text: "Segredo", to }),
				400,
				"invalid_input",
			);
		}
		expect(await storedMessages(tableId)).toEqual([]);
	});
});
