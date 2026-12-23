import { describe, expect, it } from "vitest";
import { RECOVERY_TTL_MS, isValidInviteCode, type MyTables, type TableEvent } from "@rpg/core";
import {
	authed,
	call,
	connect,
	createDevice,
	createGmTable,
	createInvite,
	createRecovery,
	getTicket,
	joinWith,
	postConversation,
	postReadCursor,
	postStory,
	seatIdOf,
	seatRecovery,
	snapshotOf,
	tableWith,
	upgrade,
	visibleEvents,
	waitFor,
	type CreatedDevice,
} from "./helpers";

/** The table ids GET /api/me/tables lists for a device. */
async function myTableIds(token: string): Promise<string[]> {
	const response = await call("/api/me/tables", authed(token));
	expect(response.status).toBe(200);
	return (await response.json<MyTables>()).tables.map((table) => table.tableId);
}

type Scene = {
	tableId: string;
	gm: CreatedDevice;
	/** Ana's first device, and its seat. */
	ana: CreatedDevice;
	anaSeat: string;
	bia: CreatedDevice;
};

/** The GM (Bea), Ana and Bia, with Sessão 1 open. */
async function scene(): Promise<Scene> {
	const { gm, players, tableId } = await tableWith(["Ana", "Bia"], { chapter: true });
	const [ana, bia] = players as [CreatedDevice, CreatedDevice];
	return { tableId, gm, ana, anaSeat: await seatIdOf(ana.token, tableId), bia };
}

describe("a code from the GM gives a player their seat back (ACCS-05, Phase 2 D-20 to D-22)", () => {
	it("the GM makes a 24-hour code for the seat and reads it back", async () => {
		const { tableId, gm, anaSeat } = await scene();
		expect(await (await seatRecovery(gm.token, tableId, anaSeat)).json()).toEqual({
			recovery: null,
		});
		const response = await seatRecovery(gm.token, tableId, anaSeat, "POST");
		expect(response.status).toBe(201);
		const code = await response.json<{ code: string; createdAt: number; expiresAt: number }>();
		expect(isValidInviteCode(code.code)).toBe(true);
		expect(code.expiresAt - code.createdAt).toBe(RECOVERY_TTL_MS);
		expect(await (await seatRecovery(gm.token, tableId, anaSeat)).json()).toEqual({
			recovery: code,
		});
	});

	it("a new device gets the seat, its messages, a whisper it had received and what it had read", async () => {
		const { tableId, gm, ana, anaSeat, bia } = await scene();
		await postStory(ana.token, tableId, { type: "action", text: "Abro a porta." });
		await postStory(gm.token, tableId, { type: "narration", text: "Só você viu.", to: [anaSeat] });
		const said = await postConversation(bia.token, tableId, { text: "Oi" });
		const { event: read } = await said.json<{ event: TableEvent }>();
		expect((await postReadCursor(ana.token, tableId, read.seq)).status).toBe(200);
		const before = await snapshotOf(ana.token, tableId);

		const { code } = await createRecovery(gm.token, tableId, anaSeat);
		const fresh = await createDevice("Ana");
		const redeemed = await joinWith(fresh.token, code);
		expect(redeemed.status).toBe(200);
		expect(await redeemed.json()).toEqual({ tableId, alreadyMember: false });

		const after = await snapshotOf(fresh.token, tableId);
		expect(after.mySeatId).toBe(anaSeat);
		expect(after.story).toEqual(before.story);
		const bodies = visibleEvents(after).map((event) => event.body);
		expect(bodies).toEqual(expect.arrayContaining(["Abro a porta.", "Só você viu.", "Oi"]));
		expect(after.conversationCursor).toBe(read.seq);
		// Nobody was added, and everybody can see that the seat moved (Phase 2 D-34).
		expect(after.seats.items.map((seat) => [seat.id, seat.status])).toEqual(
			before.seats.items.map((seat) => [seat.id, "active"]),
		);
		for (const { token } of [gm, bia, fresh]) {
			expect((await snapshotOf(token, tableId)).conversation.events.at(-1)).toMatchObject({
				type: "seat.recovered",
				seatId: anaSeat,
				body: "",
				chapterNumber: null,
				audience: { kind: "table" },
			});
		}
	});

	it("never touches the person's other tables (D-20)", async () => {
		const { tableId, gm, ana, anaSeat } = await scene();
		const other = await createGmTable("Dora", "Outra Mesa");
		const invite = await createInvite(other.gm.token, other.tableId);
		expect((await joinWith(ana.token, invite.code)).status).toBe(200);
		const otherBefore = await snapshotOf(ana.token, other.tableId);

		const { code } = await createRecovery(gm.token, tableId, anaSeat);
		const fresh = await createDevice("Aninha");
		expect((await joinWith(fresh.token, code)).status).toBe(200);

		expect(await snapshotOf(ana.token, other.tableId)).toEqual(otherBefore);
		expect(await myTableIds(ana.token)).toEqual([other.tableId]);
		expect(await myTableIds(fresh.token)).toEqual([tableId]);
		const refused = await call(`/api/tables/${other.tableId}/snapshot`, authed(fresh.token));
		expect(refused.status).toBe(404);
		expect(await refused.json()).toEqual({ error: "not_member" });
	});

	it("the old device loses the seat at once: its sockets close with 4001 and its ticket opens nothing", async () => {
		const { tableId, gm, ana, anaSeat, bia } = await scene();
		const old = [await connect(ana.token, tableId), await connect(ana.token, tableId)];
		const biaSocket = await connect(bia.token, tableId);
		const ticket = await getTicket(ana.token, tableId);
		// Positive control: a ticket taken the same way opens a socket while the seat is still there.
		const control = await upgrade(tableId, await getTicket(ana.token, tableId));
		expect(control.status).toBe(101);
		control.webSocket!.accept();

		const { code } = await createRecovery(gm.token, tableId, anaSeat);
		const fresh = await createDevice("Ana");
		expect((await joinWith(fresh.token, code)).status).toBe(200);

		const refused = await upgrade(tableId, ticket);
		expect(refused.status).toBe(401);
		expect(await refused.json()).toEqual({ error: "ticket_invalid" });
		await waitFor(() => old.every((client) => client.closed.length > 0));
		for (const client of old) expect(client.closed).toEqual([4001]);

		// The others stay connected and are told, and presence no longer counts the old sockets.
		await waitFor(() => biaSocket.rawFrames.some((raw) => raw.includes('"seat.recovered"')));
		const presence = biaSocket.messages.filter((message) => message.type === "presence");
		expect(presence.at(-1)).toMatchObject({ online: [await seatIdOf(bia.token, tableId)] });
		expect(biaSocket.closed).toEqual([]);
		biaSocket.ws.close(1000, "done");
	});
});
