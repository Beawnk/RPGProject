import { describe, expect, it } from "vitest";
import { evictDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { catchUpPageSchema, catchUpStep, type TableEvent } from "@rpg/core";
import {
	authed,
	call,
	catchUpAll,
	changeChapter,
	connect,
	createDevice,
	getEvents,
	insertEvents,
	json,
	numbered,
	openChapter,
	postConversation,
	postEdit,
	postReadCursor,
	postStory,
	postWhisper,
	seatIdOf,
	snapshotOf,
	tableWith,
	waitFor,
	textOf,
	type RawEvent,
} from "./helpers";

/** GM Bea, Ana, Bia and Caio, with Sessão 1 open. */
async function setUp() {
	const { gm, players, tableId } = await tableWith(["Ana", "Bia", "Caio"], { chapter: true });
	const [ana, bia, caio] = players.map((player) => player.token) as [string, string, string];
	const seats = {
		gm: await seatIdOf(gm.token, tableId),
		ana: await seatIdOf(ana, tableId),
		bia: await seatIdOf(bia, tableId),
		caio: await seatIdOf(caio, tableId),
	};
	return { gm: gm.token, ana, bia, caio, seats, tableId, room: env.TABLE_ROOM.getByName(tableId) };
}

type Table = Awaited<ReturnType<typeof setUp>>;

const created = async (answer: Promise<Response>) => expect((await answer).status).toBe(201);
const bodies = (events: TableEvent[]) => events.map((event) => textOf(event) || event.type);
const seqs = (events: TableEvent[]) => events.map((event) => event.seq);

/** What the table did while Ana was away. Returns the bodies (or types) she has to end up with. */
async function playWithoutAna({ gm, bia, seats, tableId }: Table): Promise<string[]> {
	const forAna = { to: [seats.ana], text: "só Ana" };
	const forCaio = { to: [seats.caio], text: "oculto" };
	await created(postStory(gm, tableId, { type: "narration", text: "A porta range." }));
	await created(postConversation(bia, tableId, { text: "Volto já." }));
	await created(postWhisper(gm, tableId, { channel: "story", type: "narration", ...forAna }));
	await created(postConversation(bia, tableId, forCaio));
	// A long stretch, so the pages have to be walked: half of it is hidden from Ana.
	const stretch: RawEvent[] = numbered(seats.gm, 230).flatMap((row, i) => [
		row,
		{ ...row, body: `oculto ${i}`, to: [seats.bia] },
	]);
	await insertEvents(tableId, stretch);
	await created(openChapter(gm, tableId, { title: "O porão" }));
	await created(postStory(gm, tableId, { type: "narration", text: "Escuro." }));
	return [
		"A porta range.",
		"Volto já.",
		"só Ana",
		...numbered(seats.gm, 230).map((row) => row.body),
		"chapter.closed",
		"chapter.opened",
		"Escuro.",
	];
}

async function expectAnaGetsAll(table: Table, cursor: number, expected: string[]) {
	const { events, pages } = await catchUpAll(table.ana, table.tableId, cursor);
	expect(bodies(events)).toEqual(expected);
	expect(seqs(events)).toEqual([...new Set(seqs(events))].sort((a, b) => a - b));
	expect(seqs(events).every((seq) => seq > cursor)).toBe(true);
	expect(pages).toHaveLength(3);
	// Every page has the final lists, so a session is known before its first event arrives.
	for (const page of pages) {
		expect(page.chapters.items.map((chapter) => chapter.number)).toEqual([1, 2]);
		expect(page.mySeatId).toBe(table.seats.ana);
	}
	const snapshot = await snapshotOf(table.ana, table.tableId);
	expect(pages.at(-1)).toMatchObject({
		headSeq: snapshot.headSeq,
		scannedThrough: snapshot.headSeq,
		chapters: snapshot.chapters,
		seats: snapshot.seats,
	});
}

describe("GET /api/tables/:tableId/events (FEED-08, Phase 2 D-27)", () => {
	it("gives back exactly what a dropped player missed, in order and once", async () => {
		const table = await setUp();
		const socket = await connect(table.ana, table.tableId);
		const { headSeq } = await snapshotOf(table.ana, table.tableId);
		socket.ws.close(1000, "drop");
		const expected = await playWithoutAna(table);
		await expectAnaGetsAll(table, headSeq, expected);
	});

	it("gives back the same after a restart that closed every socket", async () => {
		const table = await setUp();
		const socket = await connect(table.ana, table.tableId);
		let closed = false;
		socket.ws.addEventListener("close", () => {
			closed = true;
		});
		const { headSeq } = await snapshotOf(table.ana, table.tableId);
		await evictDurableObject(table.room, { webSockets: "close" });
		await waitFor(() => closed);
		const expected = await playWithoutAna(table);
		await evictDurableObject(table.room, { webSockets: "close" });
		await expectAnaGetsAll(table, headSeq, expected);
	});

	it("brings a session closed and reopened meanwhile (FEED-06)", async () => {
		const { gm, ana, tableId } = await setUp();
		const before = await snapshotOf(ana, tableId);
		expect((await changeChapter(gm, tableId, 1, "close")).status).toBe(200);
		const closed = await catchUpAll(ana, tableId, before.headSeq);
		expect(closed.events.map((e) => [e.type, e.chapterNumber])).toEqual([["chapter.closed", 1]]);
		expect(closed.pages[0]!.chapters.items[0]!.closedAt).toEqual(expect.any(Number));

		expect((await changeChapter(gm, tableId, 1, "reopen")).status).toBe(200);
		const both = await catchUpAll(ana, tableId, before.headSeq);
		expect(bodies(both.events)).toEqual(["chapter.closed", "chapter.reopened"]);
		expect(both.pages[0]!.chapters).toEqual({
			revision: before.chapters.revision + 2,
			items: before.chapters.items,
		});
	});

	it("brings the edits missed offline in seq order, and not the one of a hidden whisper (FEED-05)", async () => {
		const { gm, ana, bia, seats, tableId } = await setUp();
		const post = async (answer: Promise<Response>) => {
			const response = await answer;
			expect(response.status).toBe(201);
			return (await response.json<{ event: TableEvent }>()).event;
		};
		const narration = await post(postStory(gm, tableId, { type: "narration", text: "Uma prota." }));
		const forAna = {
			channel: "story" as const,
			type: "speech" as const,
			to: [seats.ana],
			text: "pssiu",
		};
		const whisper = await post(postWhisper(bia, tableId, forAna));
		const hidden = await post(postWhisper(bia, tableId, { ...forAna, to: [seats.caio] }));
		const { headSeq } = await snapshotOf(ana, tableId);

		await created(postEdit(gm, tableId, narration.seq, { text: "Uma porta." }));
		await created(postEdit(bia, tableId, hidden.seq, { text: "oculto" }));
		await created(postConversation(gm, tableId, { text: "Volto já." }));
		await created(postEdit(bia, tableId, whisper.seq, { text: "psiu" }));

		const { events } = await catchUpAll(ana, tableId, headSeq);
		expect(events.map((event) => [event.seq, event.type, event.targetSeq, textOf(event)])).toEqual([
			[headSeq + 1, "message.edited", narration.seq, "Uma porta."],
			[headSeq + 3, "message", null, "Volto já."],
			[headSeq + 4, "message.edited", whisper.seq, "psiu"],
		]);
		expect(events[2]?.audience).toEqual({ kind: "whisper", to: [seats.ana] });
	});

	it("passes over 250 events hidden from the reader in two requests", async () => {
		const table = await setUp();
		const { headSeq } = await snapshotOf(table.bia, table.tableId);
		await insertEvents(
			table.tableId,
			numbered(table.seats.gm, 250).map((row) => ({ ...row, to: [table.seats.ana] })),
		);
		const { events, pages } = await catchUpAll(table.bia, table.tableId, headSeq);
		expect(events).toEqual([]);
		expect(pages.map((page) => page.scannedThrough)).toEqual([headSeq + 200, headSeq + 250]);
	});

	it("needs one request when exactly 200 rows are missing", async () => {
		const table = await setUp();
		const { headSeq } = await snapshotOf(table.bia, table.tableId);
		await insertEvents(table.tableId, numbered(table.seats.gm, 200));
		const { events, pages } = await catchUpAll(table.bia, table.tableId, headSeq);
		expect(events).toHaveLength(200);
		expect(pages).toHaveLength(1);
	});

	it("brings 101 answers to 101 different messages in one page, every excerpt with them (T-02.1-06-05)", async () => {
		const { ana, seats, tableId } = await setUp();
		const originals = numbered(seats.gm, 101);
		const { headSeq: before } = await snapshotOf(ana, tableId);
		await insertEvents(tableId, originals);
		const { headSeq } = await snapshotOf(ana, tableId);
		const answers = originals.map((_, i) => ({
			seatId: seats.bia,
			body: `resposta ${i + 1}`,
			replyTo: before + i + 1,
		}));
		await insertEvents(tableId, answers);

		const { events, pages } = await catchUpAll(ana, tableId, headSeq);
		expect(pages).toHaveLength(1);
		expect(events.map((event) => event.reply)).toEqual(
			originals.map(({ body }, i) => ({
				seq: before + i + 1,
				seatId: seats.gm,
				excerpt: body,
				textSeq: before + i + 1,
			})),
		);
	});

	it("answers an empty page that is already done when nothing was missed", async () => {
		const { ana, tableId } = await setUp();
		const { headSeq } = await snapshotOf(ana, tableId);
		const page = catchUpPageSchema.parse(await (await getEvents(ana, tableId, headSeq)).json());
		expect(page).toMatchObject({ events: [], scannedThrough: headSeq, headSeq });
		expect(catchUpStep(headSeq, page, true)).toBe("done");
	});

	it("tells the client to reload when its cursor is above headSeq", async () => {
		const { ana, tableId } = await setUp();
		const { headSeq } = await snapshotOf(ana, tableId);
		const after = headSeq + 5;
		const page = catchUpPageSchema.parse(await (await getEvents(ana, tableId, after)).json());
		expect(page).toMatchObject({ events: [], headSeq });
		expect(catchUpStep(after, page, true)).toBe("reload");
	});

	it("brings a name changed meanwhile, which has no event", async () => {
		const { ana, bia, seats, tableId } = await setUp();
		const before = await snapshotOf(ana, tableId);
		const rename = { ...json({ displayName: "Bia Costa" }), method: "PATCH" };
		expect((await call("/api/devices/me", authed(bia, rename))).status).toBe(200);
		const { events, pages } = await catchUpAll(ana, tableId, before.headSeq);
		expect(events).toEqual([]);
		expect(pages[0]!.seats.revision).toBeGreaterThan(before.seats.revision);
		expect(pages[0]!.seats.items.find((seat) => seat.id === seats.bia)?.displayName).toBe(
			"Bia Costa",
		);
	});

	it("every page says how much of the Conversa is unread, counted to the end of the log (D-29)", async () => {
		const { gm, ana, bia, seats, tableId } = await setUp();
		await created(postConversation(gm, tableId, { text: "Oi" }));
		const { headSeq } = await snapshotOf(ana, tableId);
		expect((await postReadCursor(ana, tableId, headSeq)).status).toBe(200);
		await created(postConversation(bia, tableId, { text: "Volto já." }));
		await created(postConversation(bia, tableId, { text: "oculto", to: [seats.caio] }));
		await insertEvents(tableId, numbered(seats.gm, 230));
		await created(postConversation(gm, tableId, { text: "Certo." }));

		const { pages } = await catchUpAll(ana, tableId, headSeq);
		expect(pages).toHaveLength(2);
		for (const page of pages) {
			expect(page).toMatchObject({ conversationCursor: headSeq, conversationUnread: 2 });
		}
		// The GM, who never read it: every message of Bia, the whisper too, and not their own.
		const forGm = await catchUpAll(gm, tableId, headSeq);
		expect(forGm.pages[0]).toMatchObject({ conversationCursor: 0, conversationUnread: 2 });
	});

	it("refuses an `after` that is not a seq with 400 invalid_input (T-02-05-05)", async () => {
		const { ana, tableId } = await setUp();
		const values = ["abc", "", "-1", "1.5", "1e3", "9007199254740992", "1%20OR%201=1"];
		for (const value of values) {
			const response = await getEvents(ana, tableId, value);
			expect(response.status, `after=${value}`).toBe(400);
			expect(await response.json()).toEqual({ error: "invalid_input" });
		}
		const missing = await call(`/api/tables/${tableId}/events`, authed(ana));
		expect(missing.status).toBe(400);
	});

	it("answers not_member to a device without a seat here", async () => {
		const { tableId } = await setUp();
		const stranger = await createDevice("Dora");
		const response = await getEvents(stranger.token, tableId, 0);
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: "not_member" });
	});
});
