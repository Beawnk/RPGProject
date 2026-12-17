import { describe, expect, it } from "vitest";
import type { Snapshot, TableEvent } from "@rpg/core";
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

function post(
	token: string,
	tableId: string,
	body: { type: string; text: string; clientCmdId?: string },
): Promise<Response> {
	return call(
		`/api/tables/${tableId}/messages`,
		authed(token, json({ clientCmdId: cmdId(), ...body })),
	);
}

async function snapshot(token: string, tableId: string): Promise<Snapshot> {
	const response = await call(`/api/tables/${tableId}/snapshot`, authed(token));
	expect(response.status).toBe(200);
	return response.json<Snapshot>();
}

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
		const { gm, tableId } = await createGmTable();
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
		const { gm, tableId } = await createGmTable();
		await expectError(
			await post(gm.token, tableId, { type: "narration", text: "   \n  " }),
			400,
			"invalid_input",
		);
	});

	it("stores CRLF as LF", async () => {
		const { gm, tableId } = await createGmTable();
		const response = await post(gm.token, tableId, { type: "narration", text: "um\r\ndois" });
		expect(response.status).toBe(201);
		const { event } = await response.json<{ event: TableEvent }>();
		expect(event.body).toBe("um\ndois");
		const stored = (await snapshot(gm.token, tableId)).events.find((e) => e.seq === event.seq);
		expect(stored?.body).toBe("um\ndois");
	});
});

describe("POST /api/tables/:tableId/messages — idempotency (T-06-07)", () => {
	it("returns the same event for a repeated clientCmdId and stores one row", async () => {
		const { gm, tableId } = await createGmTable();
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

		const copies = (await snapshot(gm.token, tableId)).events.filter((e) => e.body === "Uma vez.");
		expect(copies).toHaveLength(1);
	});
});

describe("POST /api/tables/:tableId/messages — rate limit (T-06-06)", () => {
	it("answers 429 rate_limited to the 61st message within 60 s from one device", async () => {
		const { gm, tableId } = await createGmTable();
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
		const { gm, tableId } = await createGmTable();
		const body = padded({ type: "narration", text: "Olá", clientCmdId: cmdId() });
		const response = await call(
			`/api/tables/${tableId}/messages`,
			authed(gm.token, { method: "POST", headers: { "Content-Type": "application/json" }, body }),
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: "invalid_input" });
		expect((await snapshot(gm.token, tableId)).events).toHaveLength(1);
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
		const { gm, tableId } = await createGmTable();
		const response = await post(gm.token, tableId, { type: "narration", text: "é".repeat(8000) });
		expect(response.status).toBe(201);
	});
});
