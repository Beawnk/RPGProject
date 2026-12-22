import { describe, expect, it } from "vitest";
import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { Directory } from "../src/rooms/Directory";
import { INVITE_TTL_MS, isValidInviteCode, snapshotSchema } from "@rpg/core";
import {
	authed,
	call,
	createDevice,
	createGmTable,
	createInvite,
	joinWith,
	postInvite,
	visibleEvents,
} from "./helpers";

async function snapshot(token: string, tableId: string) {
	const response = await call(`/api/tables/${tableId}/snapshot`, authed(token));
	expect(response.status).toBe(200);
	return snapshotSchema.parse(await response.json());
}

describe("POST /api/tables/:tableId/invite (D-18, D-19)", () => {
	it("gives the GM a valid code that lasts exactly 7 days", async () => {
		const { gm, tableId } = await createGmTable();
		const response = await postInvite(gm.token, tableId);
		expect(response.status).toBe(201);
		const invite = await response.json<{ code: string; createdAt: number; expiresAt: number }>();
		expect(isValidInviteCode(invite.code)).toBe(true);
		expect(invite.expiresAt - invite.createdAt).toBe(INVITE_TTL_MS);

		const state = await call(`/api/tables/${tableId}/invite`, authed(gm.token));
		expect(state.status).toBe(200);
		expect(await state.json()).toEqual({ invite, lastExpiredAt: null, playerCount: 0 });
	});

	it("shows no invite before the first one is generated", async () => {
		const { gm, tableId } = await createGmTable();
		const state = await call(`/api/tables/${tableId}/invite`, authed(gm.token));
		expect(await state.json()).toEqual({ invite: null, lastExpiredAt: null, playerCount: 0 });
	});
});

describe("POST /api/invites/:code/join (ACCS-03, D-16)", () => {
	it("seats a friend with only the code and a name and writes one member.joined", async () => {
		const { gm, tableId } = await createGmTable();
		const { code } = await createInvite(gm.token, tableId);
		const ana = await createDevice("Ana");

		const response = await joinWith(ana.token, code);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ tableId, alreadyMember: false });

		const view = await snapshot(ana.token, tableId);
		expect(view.seats.items).toHaveLength(2);
		const anaSeat = view.seats.items.find((seat) => seat.id === view.mySeatId);
		expect(anaSeat).toMatchObject({ role: "player", kind: "human", displayName: "Ana" });
		const joined = visibleEvents(view).filter((event) => event.type === "member.joined");
		expect(joined).toHaveLength(1);
		expect(joined[0]!.seatId).toBe(view.mySeatId);
	});

	it("raises the seat list revision by exactly 1, and not at all when repeated (Phase 2 D-35)", async () => {
		const { gm, tableId } = await createGmTable();
		const { code } = await createInvite(gm.token, tableId);
		const before = (await snapshot(gm.token, tableId)).seats.revision;
		const ana = await createDevice("Ana");
		await joinWith(ana.token, code);
		expect((await snapshot(gm.token, tableId)).seats.revision).toBe(before + 1);
		await joinWith(ana.token, code);
		expect((await snapshot(gm.token, tableId)).seats.revision).toBe(before + 1);
	});

	it("accepts the code typed with lowercase and a hyphen", async () => {
		const { gm, tableId } = await createGmTable();
		const { code } = await createInvite(gm.token, tableId);
		const ana = await createDevice("Ana");
		const typed = `${code.slice(0, 3)}-${code.slice(3)}`.toLowerCase();
		expect((await joinWith(ana.token, typed)).status).toBe(200);
	});

	it("is harmless to repeat: alreadyMember true and still one member.joined", async () => {
		const { gm, tableId } = await createGmTable();
		const { code } = await createInvite(gm.token, tableId);
		const ana = await createDevice("Ana");
		await joinWith(ana.token, code);

		const again = await joinWith(ana.token, code);
		expect(again.status).toBe(200);
		expect(await again.json()).toEqual({ tableId, alreadyMember: true });

		const view = await snapshot(ana.token, tableId);
		expect(view.seats.items).toHaveLength(2);
		expect(visibleEvents(view).filter((event) => event.type === "member.joined")).toHaveLength(1);
	});

	it("tells the GM using their own code that they are already a member", async () => {
		const { gm, tableId } = await createGmTable();
		const { code } = await createInvite(gm.token, tableId);
		const response = await joinWith(gm.token, code);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ tableId, alreadyMember: true });

		const view = await snapshot(gm.token, tableId);
		expect(view.seats.items).toHaveLength(1);
		expect(visibleEvents(view).filter((event) => event.type === "member.joined")).toHaveLength(0);
	});

	it("answers 404 invite_not_found for a well-formed unknown code and for a malformed one", async () => {
		const ana = await createDevice("Ana");
		for (const code of ["ZZZZZZ", "K7M3QO", "abc"]) {
			const response = await joinWith(ana.token, code);
			expect(response.status).toBe(404);
			expect(await response.json()).toEqual({ error: "invite_not_found" });
		}
	});

	it("needs a device token", async () => {
		const response = await call("/api/invites/K7M3QX/join", { method: "POST" });
		expect(response.status).toBe(401);
	});
});

describe("invite management is GM-only (T-04-02)", () => {
	it("answers 403 forbidden to a player on GET and POST", async () => {
		const { gm, tableId } = await createGmTable();
		const { code } = await createInvite(gm.token, tableId);
		const ana = await createDevice("Ana");
		await joinWith(ana.token, code);

		const read = await call(`/api/tables/${tableId}/invite`, authed(ana.token));
		expect(read.status).toBe(403);
		expect(await read.json()).toEqual({ error: "forbidden" });

		const write = await postInvite(ana.token, tableId);
		expect(write.status).toBe(403);
		expect(await write.json()).toEqual({ error: "forbidden" });

		// The refused POST did not replace the GM's invite.
		const state = await call(`/api/tables/${tableId}/invite`, authed(gm.token));
		const body = await state.json<{ invite: { code: string } | null }>();
		expect(body.invite?.code).toBe(code);
	});

	it("answers 404 not_member to a device without a seat", async () => {
		const { tableId } = await createGmTable();
		const stranger = await createDevice("Estranho");
		const read = await call(`/api/tables/${tableId}/invite`, authed(stranger.token));
		expect(read.status).toBe(404);
		expect(await read.json()).toEqual({ error: "not_member" });
		const write = await postInvite(stranger.token, tableId);
		expect(write.status).toBe(404);
		expect(await write.json()).toEqual({ error: "not_member" });
	});

	it("reserves no code in the Directory for a refused POST (WR-02)", async () => {
		const { gm, tableId } = await createGmTable();
		const { code } = await createInvite(gm.token, tableId);
		const ana = await createDevice("Ana");
		await joinWith(ana.token, code);
		const stranger = await createDevice("Estranho");

		expect((await postInvite(ana.token, tableId)).status).toBe(403);
		expect((await postInvite(stranger.token, tableId)).status).toBe(404);
		expect((await postInvite(gm.token, crypto.randomUUID())).status).toBe(404);

		const codes = await runInDurableObject(
			env.DIRECTORY.getByName("directory"),
			(_directory: Directory, state) =>
				state.storage.sql
					.exec<{ code: string }>("SELECT code FROM invite_codes WHERE table_id = ?", tableId)
					.toArray()
					.map((row) => row.code),
		);
		expect(codes).toEqual([code]);
	});
});

describe("capacity under concurrency (D-22, T-04-04)", () => {
	it("gives the 6th seat to exactly one of two concurrent joins", async () => {
		const { gm, tableId } = await createGmTable();
		const { code } = await createInvite(gm.token, tableId);
		for (let i = 0; i < 5; i++) {
			const player = await createDevice(`Jogador ${i + 1}`);
			expect((await joinWith(player.token, code)).status).toBe(200);
		}

		const [a, b] = [await createDevice("A"), await createDevice("B")];
		const results = await Promise.all([joinWith(a.token, code), joinWith(b.token, code)]);
		const statuses = results.map((response) => response.status).sort();
		expect(statuses).toEqual([200, 409]);

		const loser = results.find((response) => response.status === 409)!;
		expect(await loser.json()).toEqual({ error: "table_full" });

		const view = await snapshot(gm.token, tableId);
		expect(view.seats.items.filter((seat) => seat.role === "player")).toHaveLength(6);
		expect(visibleEvents(view).filter((event) => event.type === "member.joined")).toHaveLength(6);
	});
});
