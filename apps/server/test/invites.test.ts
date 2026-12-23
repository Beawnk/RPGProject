import { describe, expect, it } from "vitest";
import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { MAX_PLAYERS, type Snapshot } from "@rpg/core";
import type { TableRoom } from "../src/rooms/TableRoom";
import {
	authed,
	createDevice,
	createGmTable,
	createInvite,
	createRecovery,
	joinWith,
	json,
	call,
	previewAs,
	previewInvite,
	seatIdOf,
	tableWith,
} from "./helpers";

/** Moves every invite of the table into the past (D-18 expiry) straight in the room's SQLite. */
async function expireInvites(tableId: string) {
	const stub = env.TABLE_ROOM.getByName(tableId);
	await runInDurableObject(stub, async (_instance: TableRoom, state) => {
		state.storage.sql.exec("UPDATE invites SET expires_at = ?", Date.now() - 1000);
	});
}

async function seatPlayers(code: string, count: number) {
	for (let i = 0; i < count; i++) {
		const player = await createDevice(`Jogador ${i + 1}`);
		const response = await joinWith(player.token, code);
		expect(response.status).toBe(200);
	}
}

describe("GET /api/invites/:code/preview (ACCS-02)", () => {
	it("answers without a token with exactly the kind, tableName, gmName, status and expiresAt", async () => {
		const { gm, tableId } = await createGmTable("Bea", "A Sala Escura");
		const invite = await createInvite(gm.token, tableId);

		const response = await previewInvite(invite.code);
		expect(response.status).toBe(200);
		const body = await response.json<Record<string, unknown>>();
		expect(Object.keys(body).sort()).toEqual([
			"expiresAt",
			"gmName",
			"kind",
			"status",
			"tableName",
		]);
		expect(body).toEqual({
			kind: "invite",
			tableName: "A Sala Escura",
			gmName: "Bea",
			status: "ok",
			expiresAt: invite.expiresAt,
		});
	});

	it("answers a recovery code with exactly the kind, the two names, status and expiry (T-02-13-06)", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"]);
		const ana = players[0]!;
		const code = await createRecovery(gm.token, tableId, await seatIdOf(ana.token, tableId));

		// The same words for somebody without a token, with one nobody knows and with a broken one.
		const stranger = await createDevice("Ana");
		const answers = [
			await previewInvite(code.code),
			await previewAs("token-que-ninguem-conhece-0123456789", code.code),
			await previewAs("x", code.code),
			await previewAs(stranger.token, code.code),
		];
		for (const response of answers) {
			expect(response.status).toBe(200);
			expect(await response.json()).toEqual({
				kind: "recovery",
				tableName: "A Sala Escura",
				seatName: "Ana",
				status: "ok",
				expiresAt: code.expiresAt,
				replacesSeatName: null,
			});
		}
	});

	it("accepts a lowercase code with a hyphen", async () => {
		const { gm, tableId } = await createGmTable();
		const { code } = await createInvite(gm.token, tableId);
		const typed = `${code.slice(0, 3)}-${code.slice(3)}`.toLowerCase();
		expect((await previewInvite(typed)).status).toBe(200);
	});

	it("answers 404 invite_not_found for an unknown or malformed code", async () => {
		for (const code of ["ZZZZZZ", "K7M3Q0", "x"]) {
			const response = await previewInvite(code);
			expect(response.status).toBe(404);
			expect(await response.json()).toEqual({ error: "invite_not_found" });
		}
	});

	it("reports an expired invite, and join answers 410 invite_expired", async () => {
		const { gm, tableId } = await createGmTable();
		const { code } = await createInvite(gm.token, tableId);
		await expireInvites(tableId);

		const preview = await previewInvite(code);
		expect(preview.status).toBe(200);
		expect(await preview.json()).toMatchObject({ status: "expired" });

		const ana = await createDevice("Ana");
		const join = await joinWith(ana.token, code);
		expect(join.status).toBe(410);
		expect(await join.json()).toEqual({ error: "invite_expired" });
	});

	it("reports a replaced invite as revoked, and join answers 410 invite_revoked", async () => {
		const { gm, tableId } = await createGmTable();
		const old = await createInvite(gm.token, tableId);
		const fresh = await createInvite(gm.token, tableId);
		expect(fresh.code).not.toBe(old.code);

		const preview = await previewInvite(old.code);
		expect(await preview.json()).toMatchObject({ status: "revoked" });

		const ana = await createDevice("Ana");
		const join = await joinWith(ana.token, old.code);
		expect(join.status).toBe(410);
		expect(await join.json()).toEqual({ error: "invite_revoked" });

		expect(await (await previewInvite(fresh.code)).json()).toMatchObject({ status: "ok" });
		expect((await joinWith(ana.token, fresh.code)).status).toBe(200);
	});

	it("reports a full table, and the 7th player gets 409 table_full (D-22)", async () => {
		const { gm, tableId } = await createGmTable();
		const { code } = await createInvite(gm.token, tableId);
		await seatPlayers(code, MAX_PLAYERS);

		expect(await (await previewInvite(code)).json()).toMatchObject({ status: "full" });

		const seventh = await createDevice("Sétimo");
		const join = await joinWith(seventh.token, code);
		expect(join.status).toBe(409);
		expect(await join.json()).toEqual({ error: "table_full" });
	});
});

describe("rate limiting (T-04-01)", () => {
	it("answers 429 rate_limited to the 31st preview from one IP inside 60 s", async () => {
		const ip = "203.0.113.7";
		for (let i = 0; i < 30; i++) {
			expect((await previewInvite("ZZZZZZ", ip)).status).toBe(404);
		}
		const blocked = await previewInvite("ZZZZZZ", ip);
		expect(blocked.status).toBe(429);
		expect(await blocked.json()).toEqual({ error: "rate_limited" });

		// Another IP is not affected.
		expect((await previewInvite("ZZZZZZ", "203.0.113.8")).status).toBe(404);
	});

	it("limits device creation and join from one IP too", async () => {
		const ip = "203.0.113.9";
		const headers = { "cf-connecting-ip": ip };
		let last = 0;
		for (let i = 0; i < 31; i++) {
			last = (await call("/api/devices", json({ displayName: `D${i}` }, headers))).status;
		}
		expect(last).toBe(429);

		const ana = await createDevice("Ana");
		const join = await call("/api/invites/ZZZZZZ/join", {
			method: "POST",
			headers: { Authorization: `Bearer ${ana.token}`, ...headers },
		});
		expect(join.status).toBe(429);
	});
});

function revokeInvite(token: string, tableId: string): Promise<Response> {
	return call(`/api/tables/${tableId}/invite`, authed(token, { method: "DELETE" }));
}

describe("DELETE /api/tables/:tableId/invite (D-18)", () => {
	it("revokes the active code: join answers 410 invite_revoked, seated players stay", async () => {
		const { gm, tableId } = await createGmTable();
		const { code } = await createInvite(gm.token, tableId);
		const ana = await createDevice("Ana");
		expect((await joinWith(ana.token, code)).status).toBe(200);

		const response = await revokeInvite(gm.token, tableId);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ revoked: true });

		expect(await (await previewInvite(code)).json()).toMatchObject({ status: "revoked" });
		const bruno = await createDevice("Bruno");
		const join = await joinWith(bruno.token, code);
		expect(join.status).toBe(410);
		expect(await join.json()).toEqual({ error: "invite_revoked" });

		const snapshot = await call(`/api/tables/${tableId}/snapshot`, authed(ana.token));
		expect(snapshot.status).toBe(200);
		const { seats } = await snapshot.json<Snapshot>();
		expect(seats.items.map((seat) => seat.displayName)).toContain("Ana");

		const state = await call(`/api/tables/${tableId}/invite`, authed(gm.token));
		expect(await state.json()).toMatchObject({ invite: null, lastExpiredAt: null, playerCount: 1 });
	});

	it("answers 403 forbidden to a player and 404 not_member to a stranger", async () => {
		const { gm, tableId } = await createGmTable();
		const { code } = await createInvite(gm.token, tableId);
		const ana = await createDevice("Ana");
		expect((await joinWith(ana.token, code)).status).toBe(200);

		const asPlayer = await revokeInvite(ana.token, tableId);
		expect(asPlayer.status).toBe(403);
		expect(await asPlayer.json()).toEqual({ error: "forbidden" });

		const stranger = await createDevice("Carla");
		const asStranger = await revokeInvite(stranger.token, tableId);
		expect(asStranger.status).toBe(404);
		expect(await asStranger.json()).toEqual({ error: "not_member" });

		expect(await (await previewInvite(code)).json()).toMatchObject({ status: "ok" });
	});

	it("is idempotent: a second revoke answers 200 with revoked false", async () => {
		const { gm, tableId } = await createGmTable();
		await createInvite(gm.token, tableId);
		expect(await (await revokeInvite(gm.token, tableId)).json()).toEqual({ revoked: true });

		const again = await revokeInvite(gm.token, tableId);
		expect(again.status).toBe(200);
		expect(await again.json()).toEqual({ revoked: false });
	});

	it("lets the GM generate a working code after revoking", async () => {
		const { gm, tableId } = await createGmTable();
		await createInvite(gm.token, tableId);
		await revokeInvite(gm.token, tableId);
		const fresh = await createInvite(gm.token, tableId);

		const ana = await createDevice("Ana");
		expect((await joinWith(ana.token, fresh.code)).status).toBe(200);
	});
});
