import { describe, expect, it } from "vitest";
import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
	MAX_PLAYERS,
	RECOVERY_TTL_MS,
	isValidInviteCode,
	type CatchUpPage,
	type ErrorCode,
	type MyTables,
	type TableEvent,
} from "@rpg/core";
import type { Directory } from "../src/rooms/Directory";
import type { TableRoom } from "../src/rooms/TableRoom";
import {
	authed,
	call,
	changeChapter,
	connect,
	createDevice,
	createGmTable,
	createInvite,
	createRecovery,
	getChapterPage,
	getConversationPage,
	getEvents,
	getTicket,
	getVersions,
	joinWith,
	openChapter,
	postConversation,
	postEdit,
	postInvite,
	postReadCursor,
	postStory,
	previewAs,
	previewInvite,
	renameChapter,
	seatIdOf,
	seatRecovery,
	snapshotOf,
	tableWith,
	ticketFor,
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

/** Every row the room and the Directory hold about this table: equal before and after = nothing written. */
async function everythingStored(tableId: string): Promise<unknown> {
	const room = await runInDurableObject(
		env.TABLE_ROOM.getByName(tableId),
		(_room: TableRoom, state) =>
			[
				"table_meta",
				"seats",
				"events",
				"invites",
				"recovery_codes",
				"seat_moves",
				"ws_tickets",
				"read_cursors",
				"chapters",
			].map((table) => state.storage.sql.exec(`SELECT * FROM ${table}`).toArray()),
	);
	const index = await inDirectory((sql) =>
		["memberships", "invite_codes"].map((table) =>
			sql.exec(`SELECT * FROM ${table} WHERE table_id = ?`, tableId).toArray(),
		),
	);
	return { room, index };
}

function inRoom<T>(tableId: string, run: (sql: SqlStorage, room: TableRoom) => T): Promise<T> {
	return runInDurableObject(env.TABLE_ROOM.getByName(tableId), (room: TableRoom, state) =>
		run(state.storage.sql, room),
	);
}

function inDirectory<T>(run: (sql: SqlStorage) => T): Promise<T> {
	return runInDurableObject(env.DIRECTORY.getByName("directory"), (_directory: Directory, state) =>
		run(state.storage.sql),
	);
}

async function expectError(answer: Promise<Response>, status: number, error: ErrorCode) {
	const response = await answer;
	expect([response.status, await response.json()]).toEqual([status, { error }]);
}

/** The scene plus Ana's second device, which joined with the group's invite and got a seat of its own. */
async function sceneWithDuplicate() {
	const base = await scene();
	const { code: invite } = await createInvite(base.gm.token, base.tableId);
	const second = await createDevice("Ana nova");
	expect((await joinWith(second.token, invite)).status).toBe(200);
	return { ...base, invite, second, secondSeat: await seatIdOf(second.token, base.tableId) };
}

describe("a device that already had a newer seat at the table (Phase 2 D-23)", () => {
	it("becomes the recovered seat, and the newer one stays only as the name of its messages", async () => {
		const { tableId, gm, ana, anaSeat, bia, second, secondSeat } = await sceneWithDuplicate();
		await postConversation(second.token, tableId, { text: "Sou eu de novo" });
		const { event: last } = await (
			await postConversation(bia.token, tableId, { text: "Oi, Ana" })
		).json<{ event: TableEvent }>();
		// Each seat read a different part of the Conversa.
		const first = (await snapshotOf(ana.token, tableId)).conversation.events[0]!.seq;
		expect((await postReadCursor(ana.token, tableId, first)).status).toBe(200);
		expect((await postReadCursor(second.token, tableId, last.seq)).status).toBe(200);
		const secondSocket = await connect(second.token, tableId);
		const ticket = await getTicket(second.token, tableId);
		const { code } = await createRecovery(gm.token, tableId, anaSeat);

		// What the person is told before: only on the very device that has the newer seat.
		expect(await (await previewAs(second.token, code)).json()).toMatchObject({
			seatName: "Ana",
			replacesSeatName: "Ana nova",
		});
		for (const response of [await previewInvite(code), await previewAs(bia.token, code)]) {
			expect(JSON.stringify(await response.json())).not.toContain("Ana nova");
		}

		expect((await joinWith(second.token, code)).status).toBe(200);
		const view = await snapshotOf(second.token, tableId);
		expect(view.mySeatId).toBe(anaSeat);
		expect(view.seats.items).toHaveLength(4);
		expect(view.seats.items.find((seat) => seat.id === secondSeat)).toMatchObject({
			displayName: "Ana nova",
			status: "inactive",
		});
		expect(visibleEvents(view).find((event) => event.body === "Sou eu de novo")).toMatchObject({
			seatId: secondSeat,
		});
		// The recovered seat goes on from its own cursor, never from the other seat's.
		expect(view.conversationCursor).toBe(first);

		// The newer seat holds nothing any more: no device, no socket, no ticket, no code.
		const devices = await inRoom(tableId, (sql) =>
			sql.exec("SELECT device_id FROM seats WHERE id = ?", secondSeat).one(),
		);
		expect(devices).toEqual({ device_id: null });
		await waitFor(() => secondSocket.closed.length > 0);
		expect(secondSocket.closed).toEqual([1012]);
		await expectError(upgrade(tableId, ticket), 401, "ticket_invalid");
		await expectError(seatRecovery(gm.token, tableId, secondSeat, "POST"), 404, "not_found");
		await expectError(
			postConversation(bia.token, tableId, { text: "psiu", to: [secondSeat] }),
			400,
			"invalid_input",
		);

		// Presence knows the recovered seat only.
		const socket = await connect(second.token, tableId);
		await waitFor(() => socket.messages.some((message) => message.type === "presence"));
		const presence = socket.messages.filter((message) => message.type === "presence");
		expect(presence.at(-1)).toMatchObject({ online: [anaSeat] });
		socket.ws.close(1000, "done");
	});

	it("another window of that device comes back as the recovered seat (1012, not 4001)", async () => {
		const { tableId, gm, anaSeat, second, secondSeat } = await sceneWithDuplicate();
		const windows = [await connect(second.token, tableId), await connect(second.token, tableId)];
		const seen = (await snapshotOf(second.token, tableId)).headSeq;
		const { code } = await createRecovery(gm.token, tableId, anaSeat);
		expect((await joinWith(second.token, code)).status).toBe(200);
		await waitFor(() => windows.every((client) => client.closed.length > 0));
		for (const client of windows) expect(client.closed).toEqual([1012]);

		// What each window does next: a new ticket, and what it missed since its own cursor.
		const again = await connect(second.token, tableId);
		const response = await getEvents(second.token, tableId, seen);
		expect(response.status).toBe(200);
		const page = await response.json<CatchUpPage>();
		expect(page.mySeatId).toBe(anaSeat);
		expect(page.mySeatId).not.toBe(secondSeat);
		expect(page.events.map((event) => event.type)).toContain("seat.recovered");
		expect(again.closed).toEqual([]);
		again.ws.close(1000, "done");
	});

	it("frees its place: 5 players plus an inactive seat take one more, 6 do not", async () => {
		const names = Array.from({ length: MAX_PLAYERS - 1 }, (_, i) => `Jogador ${i + 1}`);
		const { gm, players, tableId } = await tableWith(names);
		const { code: invite } = await createInvite(gm.token, tableId);
		const second = await createDevice("Jogador 1 de novo");
		expect((await joinWith(second.token, invite)).status).toBe(200);
		expect(await (await previewInvite(invite)).json()).toMatchObject({ status: "full" });

		const seat = await seatIdOf(players[0]!.token, tableId);
		const { code } = await createRecovery(gm.token, tableId, seat);
		expect((await joinWith(second.token, code)).status).toBe(200);
		const state = await call(`/api/tables/${tableId}/invite`, authed(gm.token));
		expect(await state.json()).toMatchObject({ playerCount: MAX_PLAYERS - 1 });
		expect(await (await previewInvite(invite)).json()).toMatchObject({ status: "ok" });

		expect((await joinWith((await createDevice("Sexto")).token, invite)).status).toBe(200);
		await expectError(joinWith((await createDevice("Sétimo")).token, invite), 409, "table_full");
	});

	it("a code the replaced seat still had dies with it", async () => {
		const { tableId, gm, anaSeat, second, secondSeat } = await sceneWithDuplicate();
		const forSecond = await createRecovery(gm.token, tableId, secondSeat);
		const forAna = await createRecovery(gm.token, tableId, anaSeat);
		expect((await joinWith(second.token, forAna.code)).status).toBe(200);

		expect(await (await previewInvite(forSecond.code)).json()).toMatchObject({ status: "revoked" });
		const other = await createDevice("Outra");
		await expectError(joinWith(other.token, forSecond.code), 410, "recovery_revoked");
	});
});

describe("a code that is no good writes nothing (Phase 2 D-21)", () => {
	it("cancelled, replaced, used by another device and expired: 410, each with its own code", async () => {
		const { tableId, gm, anaSeat, bia } = await scene();
		const fresh = await createDevice("Ana");
		const refused = async (code: string, error: ErrorCode, status: string) => {
			const before = await everythingStored(tableId);
			expect(await (await previewAs(fresh.token, code)).json()).toMatchObject({ status });
			await expectError(joinWith(fresh.token, code), 410, error);
			expect(await everythingStored(tableId)).toEqual(before);
		};

		const cancelled = await createRecovery(gm.token, tableId, anaSeat);
		const revoke = () => seatRecovery(gm.token, tableId, anaSeat, "DELETE");
		expect(await (await revoke()).json()).toEqual({ revoked: true });
		expect(await (await revoke()).json()).toEqual({ revoked: false });
		expect(await (await seatRecovery(gm.token, tableId, anaSeat)).json()).toEqual({
			recovery: null,
		});
		await refused(cancelled.code, "recovery_revoked", "revoked");

		const replaced = await createRecovery(gm.token, tableId, anaSeat);
		const expired = await createRecovery(gm.token, tableId, anaSeat);
		await refused(replaced.code, "recovery_revoked", "revoked");

		await inRoom(tableId, (sql) =>
			sql.exec(
				"UPDATE recovery_codes SET expires_at = ? WHERE code = ?",
				Date.now() - 1000,
				expired.code,
			),
		);
		await refused(expired.code, "recovery_expired", "expired");
		expect(await (await seatRecovery(gm.token, tableId, anaSeat)).json()).toEqual({
			recovery: null,
		});

		const used = await createRecovery(gm.token, tableId, anaSeat);
		const winner = await createDevice("Ana");
		expect((await joinWith(winner.token, used.code)).status).toBe(200);
		await refused(used.code, "recovery_used", "used");
		// The code of one seat never cancels the code of another.
		const forBia = await createRecovery(gm.token, tableId, await seatIdOf(bia.token, tableId));
		await createRecovery(gm.token, tableId, anaSeat);
		expect(await (await previewInvite(forBia.code)).json()).toMatchObject({ status: "ok" });
	});

	it("lasts exactly 24 hours: the last millisecond works, the next one does not", async () => {
		const { tableId, gm, anaSeat } = await scene();
		const { code, expiresAt } = await createRecovery(gm.token, tableId, anaSeat);
		const redeemAt = (now: number) =>
			inRoom(tableId, (_sql, room) => room.redeemCode("device-new", "Ana", code, now));
		expect(await redeemAt(expiresAt)).toEqual({ ok: false, error: "recovery_expired" });
		expect(await redeemAt(expiresAt - 1)).toMatchObject({ ok: true });
	});

	it("an unknown code is an unknown code: 404 invite_not_found", async () => {
		const device = await createDevice("Ana");
		await expectError(joinWith(device.token, "ZZZZZZ"), 404, "invite_not_found");
		await expectError(previewInvite("ZZZZZZ"), 404, "invite_not_found");
	});

	it("two devices with the same code at the same time: exactly one gets the seat", async () => {
		const { tableId, gm, anaSeat } = await scene();
		const { code } = await createRecovery(gm.token, tableId, anaSeat);
		const devices = [await createDevice("Ana"), await createDevice("Ladra")];
		const answers = await Promise.all(devices.map(({ token }) => joinWith(token, code)));
		expect(answers.map((response) => response.status).sort()).toEqual([200, 410]);
		const loser = devices[answers.findIndex((response) => response.status === 410)]!;
		await expectError(
			Promise.resolve(answers.find((response) => response.status === 410)!),
			410,
			"recovery_used",
		);
		await expectError(
			call(`/api/tables/${tableId}/snapshot`, authed(loser.token)),
			404,
			"not_member",
		);
	});
});

describe("the same device asks again (a retry after a lost answer)", () => {
	it("gets the same answer, writes no second event and repairs the index", async () => {
		const { tableId, gm, ana, anaSeat } = await scene();
		const { code } = await createRecovery(gm.token, tableId, anaSeat);
		const fresh = await createDevice("Ana");
		const first = await joinWith(fresh.token, code);
		const answer = await first.json();
		const socket = await connect(fresh.token, tableId);

		// As if the answer and the Directory call had been lost between the room and the index.
		await inDirectory((sql) => {
			sql.exec("DELETE FROM memberships WHERE device_id = ?", fresh.deviceId);
			sql.exec("UPDATE memberships SET moved_at = NULL WHERE device_id = ?", ana.deviceId);
		});
		expect(await myTableIds(fresh.token)).toEqual([]);
		expect(await (await previewAs(fresh.token, code)).json()).toMatchObject({ status: "ok" });
		const room = JSON.stringify(((await everythingStored(tableId)) as { room: unknown }).room);

		const again = await joinWith(fresh.token, code);
		expect(again.status).toBe(200);
		expect(await again.json()).toEqual(answer);
		expect(JSON.stringify(((await everythingStored(tableId)) as { room: unknown }).room)).toBe(
			room,
		);
		expect(await myTableIds(fresh.token)).toEqual([tableId]);
		expect(await myTableIds(ana.token)).toEqual([]);
		// The retry does not close the socket the person opened meanwhile.
		await postConversation(gm.token, tableId, { text: "Continua aí?" });
		await waitFor(() => socket.rawFrames.some((raw) => raw.includes("Continua aí?")));
		expect(socket.closed).toEqual([]);
		socket.ws.close(1000, "done");
	});

	it("never marks as moved an old device that sits at the table again (T-02-13-08)", async () => {
		const { tableId, gm, ana, anaSeat } = await scene();
		const { code } = await createRecovery(gm.token, tableId, anaSeat);
		const fresh = await createDevice("Ana");
		expect((await joinWith(fresh.token, code)).status).toBe(200);
		expect(await myTableIds(ana.token)).toEqual([]);

		const { code: invite } = await createInvite(gm.token, tableId);
		expect((await joinWith(ana.token, invite)).status).toBe(200);
		const rejoined = await snapshotOf(ana.token, tableId);
		expect(rejoined.mySeatId).not.toBe(anaSeat);
		const marks = () => inRoom(tableId, (sql) => sql.exec("SELECT * FROM seat_moves").toArray());
		expect(await marks()).toEqual([]);

		expect((await joinWith(fresh.token, code)).status).toBe(200);
		expect(await myTableIds(ana.token)).toEqual([tableId]);
		expect(await myTableIds(fresh.token)).toEqual([tableId]);
		expect((await snapshotOf(ana.token, tableId)).mySeatId).toBe(rejoined.mySeatId);
	});

	it("a code used once stays used, even for whoever used it, when the seat went elsewhere", async () => {
		const { tableId, gm, ana, anaSeat } = await scene();
		const second = await createDevice("Ana");
		const first = await createRecovery(gm.token, tableId, anaSeat);
		expect((await joinWith(second.token, first.code)).status).toBe(200);
		// Back to the first computer, with another code.
		const back = await createRecovery(gm.token, tableId, anaSeat);
		expect((await joinWith(ana.token, back.code)).status).toBe(200);
		expect((await snapshotOf(ana.token, tableId)).mySeatId).toBe(anaSeat);
		expect(await myTableIds(ana.token)).toEqual([tableId]);

		await expectError(joinWith(second.token, first.code), 410, "recovery_used");
		await expectError(
			call(`/api/tables/${tableId}/snapshot`, authed(second.token)),
			410,
			"seat_moved",
		);
		expect(await myTableIds(second.token)).toEqual([]);
	});

	it("whoever already sits in the seat gets a success, and the code stays good", async () => {
		const { tableId, gm, ana, anaSeat } = await scene();
		const { code } = await createRecovery(gm.token, tableId, anaSeat);
		const before = await everythingStored(tableId);
		const response = await joinWith(ana.token, code);
		expect(await response.json()).toEqual({ tableId, alreadyMember: true });
		expect(await everythingStored(tableId)).toEqual(before);
		expect(await (await previewInvite(code)).json()).toMatchObject({ status: "ok" });
	});
});

describe("who may make and use a code (T-02-13-04, T-02-13-05)", () => {
	it("the GM's own device is refused and the table keeps its GM", async () => {
		const { tableId, gm, anaSeat } = await scene();
		const { code } = await createRecovery(gm.token, tableId, anaSeat);
		const before = await everythingStored(tableId);
		await expectError(joinWith(gm.token, code), 403, "forbidden");
		expect(await everythingStored(tableId)).toEqual(before);
		const view = await snapshotOf(gm.token, tableId);
		expect(view.seats.items.find((seat) => seat.id === view.mySeatId)?.role).toBe("gm");
		// The refusal did not spend the code.
		expect((await joinWith((await createDevice("Ana")).token, code)).status).toBe(200);
	});

	it.each(["GET", "POST", "DELETE"] as const)(
		"%s: only the GM, and only for an active player seat of this table",
		async (method) => {
			const { tableId, gm, ana, anaSeat, bia } = await scene();
			const active = await createRecovery(gm.token, tableId, anaSeat);
			const gmSeat = await seatIdOf(gm.token, tableId);
			const other = await tableWith(["Caio"]);
			const otherSeat = await seatIdOf(other.players[0]!.token, other.tableId);
			const before = await everythingStored(tableId);
			const ask = (token: string, seat: string) => seatRecovery(token, tableId, seat, method);

			await expectError(ask(bia.token, anaSeat), 403, "forbidden");
			await expectError(ask(ana.token, anaSeat), 403, "forbidden");
			// A player is told the same about a seat that is not there.
			await expectError(ask(bia.token, crypto.randomUUID()), 403, "forbidden");
			await expectError(ask(other.gm.token, anaSeat), 404, "not_member");
			await expectError(ask(gm.token, gmSeat), 403, "forbidden");
			await expectError(ask(gm.token, otherSeat), 404, "not_found");
			await expectError(ask(gm.token, crypto.randomUUID()), 404, "not_found");
			await expectError(ask(gm.token, "nao-e-um-id"), 404, "not_found");
			// Nothing written, not even a code reserved in the Directory.
			expect(await everythingStored(tableId)).toEqual(before);
			expect(await (await seatRecovery(gm.token, tableId, anaSeat)).json()).toEqual({
				recovery: active,
			});
		},
	);

	it("answers 429 to the 31st try from one IP in a minute, so nobody can guess a code (T-02-13-01)", async () => {
		const { tableId, gm, anaSeat } = await scene();
		const { code } = await createRecovery(gm.token, tableId, anaSeat);
		const ip = "203.0.113.30";
		for (let i = 0; i < 30; i++) expect((await previewInvite(code, ip)).status).toBe(200);
		await expectError(previewInvite(code, ip), 429, "rate_limited");
		// The redeem shares the same budget.
		const guesser = await createDevice("Curiosa");
		const redeem = call(`/api/invites/${code}/join`, {
			method: "POST",
			headers: { Authorization: `Bearer ${guesser.token}`, "cf-connecting-ip": ip },
		});
		await expectError(redeem, 429, "rate_limited");
	});
});

describe("the old device after the move (Phase 2 D-22, T-02-13-02)", () => {
	it("hears 410 seat_moved from every route of the table, never 401, and changes nothing", async () => {
		const { tableId, gm, ana, anaSeat } = await scene();
		const { token } = ana;
		const said = await postStory(token, tableId, { type: "action", text: "Abro a porta." });
		const { seq } = (await said.json<{ event: TableEvent }>()).event;
		const calls: Record<string, () => Promise<Response>> = {
			snapshot: () => call(`/api/tables/${tableId}/snapshot`, authed(token)),
			"catch-up": () => getEvents(token, tableId, 0),
			"chapter page": () => getChapterPage(token, tableId, 1),
			"Conversa page": () => getConversationPage(token, tableId, "?before=99"),
			versions: () => getVersions(token, tableId, seq),
			ticket: () => ticketFor(token, tableId),
			"read cursor": () => postReadCursor(token, tableId, 1),
			"post in the story": () => postStory(token, tableId, { type: "action", text: "Eu?" }),
			"post in the Conversa": () => postConversation(token, tableId, { text: "Eu?" }),
			edit: () => postEdit(token, tableId, seq, { text: "Outra coisa" }),
			"read invite": () => call(`/api/tables/${tableId}/invite`, authed(token)),
			"new invite": () => postInvite(token, tableId),
			"cancel invite": () =>
				call(`/api/tables/${tableId}/invite`, authed(token, { method: "DELETE" })),
			"read recovery": () => seatRecovery(token, tableId, anaSeat),
			"new recovery": () => seatRecovery(token, tableId, anaSeat, "POST"),
			"cancel recovery": () => seatRecovery(token, tableId, anaSeat, "DELETE"),
			"open chapter": () => openChapter(token, tableId),
			"close chapter": () => changeChapter(token, tableId, 1, "close"),
			"reopen chapter": () => changeChapter(token, tableId, 1, "reopen"),
			"rename chapter": () => renameChapter(token, tableId, 1, { title: "X" }),
		};
		// Positive control: before the move the same calls are answered as a player's.
		for (const [name, ask] of Object.entries(calls)) {
			expect([200, 201, 403], name).toContain((await ask()).status);
		}

		const { code } = await createRecovery(gm.token, tableId, anaSeat);
		const fresh = await createDevice("Ana");
		expect((await joinWith(fresh.token, code)).status).toBe(200);
		const before = await everythingStored(tableId);
		for (const [name, ask] of Object.entries(calls)) {
			const response = await ask();
			expect([name, response.status, await response.text()]).toEqual([
				name,
				410,
				'{"error":"seat_moved"}',
			]);
		}
		// Renaming the old device does not rename the seat it lost.
		const rename = { method: "PATCH", headers: { "Content-Type": "application/json" } };
		const renamed = await call(
			"/api/devices/me",
			authed(token, { ...rename, body: JSON.stringify({ displayName: "Impostora" }) }),
		);
		expect(renamed.status).toBe(200);
		expect(await everythingStored(tableId)).toEqual(before);
	});

	it("leaves the presence at once, even when its computer is asleep and never answers the close", async () => {
		const { tableId, gm, ana, anaSeat, bia } = await scene();
		await connect(ana.token, tableId);
		const socket = await connect(bia.token, tableId);
		const biaSeat = await seatIdOf(bia.token, tableId);
		const online = () =>
			socket.messages.flatMap((message) => (message.type === "presence" ? [message.online] : []));
		await waitFor(() => online().some((ids) => ids.includes(anaSeat)));
		// The room never hears that the socket is gone, as with a laptop that sleeps.
		await inRoom(tableId, (_sql, room) => {
			room.webSocketClose = () => {};
		});
		const { code } = await createRecovery(gm.token, tableId, anaSeat);
		expect((await joinWith((await createDevice("Ana")).token, code)).status).toBe(200);
		await waitFor(() => online().at(-1)?.join() === biaSeat);
		socket.ws.close(1000, "done");
	});

	it("no answer and no frame ever says which device it was (T-02-13-06)", async () => {
		const { tableId, gm, ana, anaSeat, bia } = await scene();
		const sockets = [await connect(gm.token, tableId), await connect(bia.token, tableId)];
		const received: string[] = [];
		const read = async (answer: Promise<Response>) => {
			received.push(await (await answer).text());
		};
		await read(seatRecovery(gm.token, tableId, anaSeat, "POST"));
		const { code } = JSON.parse(received[0]!) as { code: string };
		const fresh = await createDevice("Ana");
		await read(previewInvite(code));
		await read(joinWith(fresh.token, code));
		await read(joinWith(fresh.token, code));
		await read(previewInvite(code));
		await read(previewAs(fresh.token, code));
		await read(seatRecovery(gm.token, tableId, anaSeat));
		for (const { token } of [gm, bia, fresh]) {
			await read(call(`/api/tables/${tableId}/snapshot`, authed(token)));
			await read(getEvents(token, tableId, 0));
		}
		await read(call("/api/me/tables", authed(fresh.token)));
		await read(call(`/api/tables/${tableId}/snapshot`, authed(ana.token)));
		await waitFor(() =>
			sockets.every(({ rawFrames }) => rawFrames.some((raw) => raw.includes("seat.recovered"))),
		);
		for (const { rawFrames, ws } of sockets) {
			received.push(...rawFrames);
			ws.close(1000, "done");
		}
		for (const { deviceId } of [ana, fresh]) {
			expect(received.filter((raw) => raw.includes(deviceId))).toEqual([]);
		}
		// Positive control: the id is what the search would find, in the one place that says it.
		const me = await (await call("/api/devices/me", authed(ana.token))).text();
		expect(me).toContain(ana.deviceId);
	});
});

describe("the seat list after a recovery", () => {
	it("goes up by exactly 1, with a replaced seat too, and not at all for a refusal", async () => {
		const { tableId, gm, anaSeat, bia, second } = await sceneWithDuplicate();
		const socket = await connect(bia.token, tableId);
		const revision = async () => (await snapshotOf(gm.token, tableId)).seats.revision;
		const before = await revision();
		const { code } = await createRecovery(gm.token, tableId, anaSeat);
		await expectError(joinWith(gm.token, code), 403, "forbidden");
		expect(await revision()).toBe(before);

		expect((await joinWith(second.token, code)).status).toBe(200);
		expect(await revision()).toBe(before + 1);
		await expectError(joinWith((await createDevice("Outra")).token, code), 410, "recovery_used");
		expect((await joinWith(second.token, code)).status).toBe(200);
		expect(await revision()).toBe(before + 1);

		// The list goes out once, before the line that names the seat.
		await waitFor(() => socket.rawFrames.some((raw) => raw.includes("seat.recovered")));
		const kinds = socket.messages.map((message) => message.type);
		expect(kinds.filter((kind) => kind === "seats")).toHaveLength(1);
		expect(kinds.indexOf("seats")).toBeLessThan(kinds.indexOf("events"));
		socket.ws.close(1000, "done");
	});
});
