import { describe, expect, it } from "vitest";
import { FEED_PAGE_SIZE, feedPageSchema, type FeedPage, type TableEvent } from "@rpg/core";
import {
	cmdId,
	connect,
	createDevice,
	getConversationPage,
	insertEvents,
	numbered,
	openChapter,
	postConversation,
	postEdit,
	postReadCursor,
	postStory,
	seatIdOf,
	snapshotOf,
	tableWith,
	waitFor,
	textOf,
} from "./helpers";

async function postedEvent(response: Response): Promise<TableEvent> {
	expect(response.status).toBe(201);
	return (await response.json<{ event: TableEvent }>()).event;
}

const bodies = (events: TableEvent[] | undefined) => (events ?? []).map(textOf);

describe("Conversa: POST /messages with channel conversation (FEED-03, D-05, D-08)", () => {
	it("takes messages from the GM and from a player while no chapter is open", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"]);
		const fromGm = await postedEvent(await postConversation(gm.token, tableId, { text: "Oi!" }));
		const fromPlayer = await postedEvent(
			await postConversation(players[0]!.token, tableId, { text: "Que horas hoje?" }),
		);
		expect(fromGm).toMatchObject({
			type: "message",
			blocks: [{ type: "ooc", text: "Oi!" }],
			chapterNumber: null,
		});
		expect(fromPlayer).toMatchObject({ type: "message", chapterNumber: null });
	});

	it("takes them with a chapter open too, still without a chapter", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
		for (const token of [gm.token, players[0]!.token]) {
			const event = await postedEvent(await postConversation(token, tableId, { text: "Dúvida" }));
			expect(event).toMatchObject({ blocks: [{ type: "ooc" }], chapterNumber: null });
		}
	});

	it("reaches the other seats live", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"]);
		const client = await connect(gm.token, tableId);
		await postedEvent(await postConversation(players[0]!.token, tableId, { text: "Cheguei" }));
		await waitFor(() =>
			client.messages.some(
				(message) =>
					message.type === "events" &&
					message.events.some((event) => event.type === "message" && textOf(event) === "Cheguei"),
			),
		);
		client.ws.close();
	});

	it("never mixes the two channels: story page and Conversa page stay apart", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"]);
		await postedEvent(await postConversation(gm.token, tableId, { text: "fora 1" }));
		expect((await openChapter(gm.token, tableId)).status).toBe(201);
		await postedEvent(
			await postStory(gm.token, tableId, { type: "narration", text: "A porta range." }),
		);
		await postedEvent(await postConversation(players[0]!.token, tableId, { text: "fora 2" }));

		const { story, conversation } = await snapshotOf(players[0]!.token, tableId);
		expect(bodies(story?.page.events)).toEqual(["A porta range."]);
		expect(
			story?.page.events.some((event) => event.blocks.some(({ type }) => type === "ooc")),
		).toBe(false);
		// D-34: who created and who joined the table show here, never in a chapter.
		expect(conversation.events.map((event) => event.type)).toEqual([
			"table.created",
			"member.joined",
			"message",
			"message",
		]);
		expect(conversation.events.every((event) => event.chapterNumber === null)).toBe(true);
	});

	it("takes a whisper with the same rules as the story, still without a chapter (D-07)", async () => {
		const { gm, players, tableId } = await tableWith(["Ana", "Bia"]);
		const [ana, bia] = players;
		const biaSeat = await seatIdOf(bia!.token, tableId);
		const event = await postedEvent(
			await postConversation(ana!.token, tableId, { text: "Só nós", to: [biaSeat] }),
		);
		expect(event).toMatchObject({
			blocks: [{ type: "ooc" }],
			chapterNumber: null,
			audience: { kind: "whisper", to: [biaSeat] },
		});
		for (const token of [gm.token, ana!.token, bia!.token]) {
			const { conversation } = await snapshotOf(token, tableId);
			expect(bodies(conversation.events)).toContain("Só nós");
		}
	});

	it("answers 404 not_member to a device outside the table", async () => {
		const { tableId } = await tableWith([]);
		const stranger = await createDevice("Estranho");
		const response = await postConversation(stranger.token, tableId, { text: "Oi" });
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: "not_member" });
	});

	it("stores one row for a repeated clientCmdId", async () => {
		const { gm, tableId } = await tableWith([]);
		const body = { text: "Uma vez.", clientCmdId: cmdId() };
		const first = await postedEvent(await postConversation(gm.token, tableId, body));
		const second = await postedEvent(await postConversation(gm.token, tableId, body));
		expect(second.seq).toBe(first.seq);
		const { conversation } = await snapshotOf(gm.token, tableId);
		expect(bodies(conversation.events).filter((text) => text === "Uma vez.")).toHaveLength(1);
	});

	it("refuses a clientCmdId already used in the story", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		const clientCmdId = cmdId();
		await postedEvent(
			await postStory(gm.token, tableId, { type: "narration", text: "Era uma vez", clientCmdId }),
		);
		const response = await postConversation(gm.token, tableId, { text: "Outra", clientCmdId });
		expect(response.status).toBe(400);
	});

	it("returns the newest 50 rows with hasMoreBefore when there are more", async () => {
		const { gm, tableId } = await tableWith([]);
		for (let i = 1; i <= FEED_PAGE_SIZE + 1; i++) {
			await postedEvent(await postConversation(gm.token, tableId, { text: `mensagem ${i}` }));
		}
		const { conversation } = await snapshotOf(gm.token, tableId);
		expect(conversation.events).toHaveLength(FEED_PAGE_SIZE);
		expect(conversation.hasMoreBefore).toBe(true);
		expect(textOf(conversation.events[0]!)).toBe("mensagem 2");
		expect(textOf(conversation.events.at(-1)!)).toBe(`mensagem ${FEED_PAGE_SIZE + 1}`);
	});
});

describe("GET /conversation/events?before= (FEED-03, Phase 2 D-13)", () => {
	async function pageOf(token: string, tableId: string, before: number | null): Promise<FeedPage> {
		const response = await getConversationPage(token, tableId, `?before=${before}`);
		expect(response.status).toBe(200);
		return feedPageSchema.parse(await response.json());
	}

	it("goes back to 'criou a mesa', every message once and in order", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		const seatId = await seatIdOf(gm.token, tableId);
		// The story of the same table never shows here.
		await insertEvents(tableId, [
			...numbered(seatId, 70, null),
			{ seatId, body: "na história" },
			...numbered(seatId, 50, null),
		]);
		const { conversation } = await snapshotOf(gm.token, tableId);
		const pages = [conversation as FeedPage];
		while (pages[0]!.hasMoreBefore) {
			pages.unshift(await pageOf(gm.token, tableId, pages[0]!.beforeCursor));
		}
		// 120 messages and who created the table.
		expect(pages.map((page) => page.events.length)).toEqual([21, 50, 50]);
		const events = pages.flatMap((page) => page.events);
		expect(events[0]!.type).toBe("table.created");
		expect(bodies(events.slice(1))).toEqual([
			...Array.from({ length: 70 }, (_, i) => `#${i + 1}`),
			...Array.from({ length: 50 }, (_, i) => `#${i + 1}`),
		]);
		expect(events.every((event) => event.chapterNumber === null)).toBe(true);
	});

	it("with exactly 50 rows there is no older page; with 51 it has one row", async () => {
		const { gm, tableId } = await tableWith([]);
		const seatId = await seatIdOf(gm.token, tableId);
		await insertEvents(tableId, numbered(seatId, 49, null));
		expect((await snapshotOf(gm.token, tableId)).conversation).toMatchObject({
			hasMoreBefore: false,
		});
		await insertEvents(tableId, numbered(seatId, 1, null));
		const { conversation } = await snapshotOf(gm.token, tableId);
		expect(conversation.hasMoreBefore).toBe(true);
		const older = await pageOf(gm.token, tableId, conversation.beforeCursor);
		expect(older.events.map((event) => event.type)).toEqual(["table.created"]);
		expect(older.hasMoreBefore).toBe(false);
	});

	it("leaves out the whispers of others, and says nothing about them", async () => {
		const { gm, players, tableId } = await tableWith(["Ana", "Bia"]);
		const gmSeat = await seatIdOf(gm.token, tableId);
		const to = [await seatIdOf(players[0]!.token, tableId)];
		const secret = { seatId: gmSeat, body: "segredo", to, chapter: null };
		await insertEvents(tableId, [
			secret,
			...numbered(gmSeat, 47, null),
			...Array.from({ length: 10 }, () => secret),
		]);
		// For Bia: who created, who joined twice and 47 messages, exactly one page.
		const forBia = await pageOf(players[1]!.token, tableId, Number.MAX_SAFE_INTEGER);
		expect(forBia.events).toHaveLength(50);
		expect(bodies(forBia.events)).not.toContain("segredo");
		expect(forBia.hasMoreBefore).toBe(false);
		const forAna = await pageOf(players[0]!.token, tableId, Number.MAX_SAFE_INTEGER);
		expect(bodies(forAna.events)).toContain("segredo");
		expect(forAna.hasMoreBefore).toBe(true);
	});

	it.each(["", "?before=", "?before=abc", "?before=-1", "?after=1"])(
		"refuses '%s' with 400",
		async (query) => {
			const { gm, tableId } = await tableWith([]);
			const response = await getConversationPage(gm.token, tableId, query);
			expect(response.status).toBe(400);
			expect(await response.json()).toEqual({ error: "invalid_input" });
		},
	);

	it("answers 404 not_member to a device outside the table", async () => {
		const { tableId } = await tableWith([]);
		const stranger = await createDevice("Estranho");
		const response = await getConversationPage(stranger.token, tableId, "?before=9");
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: "not_member" });
	});
});

describe("POST /read-cursor and the unread count (FEED-03, Phase 2 D-29)", () => {
	/** GM Bea with Ana, Bia and Caio. */
	async function setUp() {
		const { gm, players, tableId } = await tableWith(["Ana", "Bia", "Caio"], { chapter: true });
		const [ana, bia, caio] = players.map((player) => player.token) as [string, string, string];
		return { gm: gm.token, ana, bia, caio, tableId };
	}
	const say = async (token: string, tableId: string, text: string, to: string[] = []) =>
		(await postedEvent(await postConversation(token, tableId, { text, to }))).seq;
	const reading = async (token: string, tableId: string) => {
		const { conversationCursor, conversationUnread } = await snapshotOf(token, tableId);
		return { cursor: conversationCursor, unread: conversationUnread };
	};
	const read = async (token: string, tableId: string, seq: number) => {
		const response = await postReadCursor(token, tableId, seq);
		expect(response.status).toBe(200);
		return response.json();
	};

	it("a seat starts with nothing read, and reading empties the count", async () => {
		const { gm, ana, tableId } = await setUp();
		await say(gm, tableId, "Oi");
		const seq = await say(gm, tableId, "Jogamos hoje?");
		expect(await reading(ana, tableId)).toEqual({ cursor: 0, unread: 2 });
		expect(await read(ana, tableId, seq)).toEqual({ seq });
		expect(await reading(ana, tableId)).toEqual({ cursor: seq, unread: 0 });
		const next = await say(gm, tableId, "Às oito.");
		expect(await reading(ana, tableId)).toEqual({ cursor: seq, unread: 1 });
		expect(next).toBeGreaterThan(seq);
	});

	it("only moves forward: a late request brings nothing back", async () => {
		const { gm, ana, tableId } = await setUp();
		const first = await say(gm, tableId, "um");
		const second = await say(gm, tableId, "dois");
		expect(await read(ana, tableId, second)).toEqual({ seq: second });
		expect(await read(ana, tableId, first)).toEqual({ seq: second });
		expect(await read(ana, tableId, 0)).toEqual({ seq: second });
		expect(await reading(ana, tableId)).toEqual({ cursor: second, unread: 0 });
	});

	it("refuses a seq above the end of the log, which would hide what comes (T-02-12-04)", async () => {
		const { gm, ana, tableId } = await setUp();
		const seq = await say(gm, tableId, "um");
		expect((await snapshotOf(ana, tableId)).headSeq).toBe(seq);
		for (const refused of [seq + 1, Number.MAX_SAFE_INTEGER, -1, 1.5, "3", null]) {
			const response = await postReadCursor(ana, tableId, refused);
			expect(response.status, String(refused)).toBe(400);
			expect(await response.json()).toEqual({ error: "invalid_input" });
		}
		expect(await reading(ana, tableId)).toEqual({ cursor: 0, unread: 1 });
	});

	it("refuses another channel and any other field (a seat only speaks for itself)", async () => {
		const { gm, ana, tableId } = await setUp();
		await say(gm, tableId, "um");
		const seatId = await seatIdOf(gm, tableId);
		for (const extra of [{ channel: "story" }, { seatId }]) {
			expect((await postReadCursor(ana, tableId, 1, extra)).status).toBe(400);
		}
	});

	it("my own messages, system lines, edits and the story never count", async () => {
		const { gm, ana, tableId } = await setUp();
		const seq = await say(gm, tableId, "Oi");
		await read(ana, tableId, seq);
		await say(ana, tableId, "Cheguei");
		expect((await postEdit(gm, tableId, seq, { text: "Olá" })).status).toBe(201);
		await postedEvent(await postStory(gm, tableId, { type: "narration", text: "Escuro." }));
		expect((await openChapter(gm, tableId)).status).toBe(201);
		expect(await reading(ana, tableId)).toEqual({ cursor: seq, unread: 0 });
		// Four seats joined or created the table: for the GM only Ana's message is news.
		expect(await reading(gm, tableId)).toEqual({ cursor: 0, unread: 1 });
	});

	it("a whisper counts for who may read it, the GM too, and is not a number to a third player (T-02-12-01)", async () => {
		const { gm, ana, bia, caio, tableId } = await setUp();
		await say(ana, tableId, "segredo", [await seatIdOf(bia, tableId)]);
		expect((await reading(bia, tableId)).unread).toBe(1);
		expect((await reading(gm, tableId)).unread).toBe(1);
		expect((await reading(ana, tableId)).unread).toBe(0);
		expect((await reading(caio, tableId)).unread).toBe(0);
	});

	it("counts to 10 and stops: 9, 10 and 12 messages answer 9, 10 and 10", async () => {
		const { gm, ana, tableId } = await setUp();
		for (let i = 1; i <= 9; i++) await say(gm, tableId, `mensagem ${i}`);
		expect((await reading(ana, tableId)).unread).toBe(9);
		await say(gm, tableId, "mensagem 10");
		expect((await reading(ana, tableId)).unread).toBe(10);
		await say(gm, tableId, "mensagem 11");
		await say(gm, tableId, "mensagem 12");
		expect((await reading(ana, tableId)).unread).toBe(10);
	});

	it("answers 404 not_member to a device outside the table", async () => {
		const { tableId } = await tableWith([]);
		const stranger = await createDevice("Estranho");
		const response = await postReadCursor(stranger.token, tableId, 0);
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: "not_member" });
	});

	it("has its own budget of 60 per minute, apart from messages and reads (T-02-12-03)", async () => {
		const { gm, tableId } = await tableWith([]);
		const statuses: number[] = [];
		for (let i = 0; i < 61; i++) {
			statuses.push((await postReadCursor(gm.token, tableId, 1)).status);
		}
		expect(statuses.slice(0, 60).every((status) => status === 200)).toBe(true);
		expect(statuses[60]).toBe(429);
		await say(gm.token, tableId, "ainda posso falar");
		await snapshotOf(gm.token, tableId);
	});
});
