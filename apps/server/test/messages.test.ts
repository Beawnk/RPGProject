import { describe, expect, it } from "vitest";
import type { TableEvent } from "@rpg/core";
import {
	authed,
	call,
	cmdId,
	createDevice,
	createGmTable,
	postStory as post,
	snapshotOf as snapshot,
	tableWith,
	visibleEvents,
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
		expect(event).toMatchObject({ type: "narration", body: "A porta range." });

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
		expect(event.body).toBe("um\ndois");
		const stored = visibleEvents(await snapshot(gm.token, tableId)).find(
			(e) => e.seq === event.seq,
		);
		expect(stored?.body).toBe("um\ndois");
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
			(e) => e.body === "Uma vez.",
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
		const body = padded({ channel: "story", type: "narration", text: "Olá", clientCmdId: cmdId() });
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
