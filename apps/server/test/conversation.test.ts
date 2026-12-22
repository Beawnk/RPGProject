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
	postStory,
	seatIdOf,
	snapshotOf,
	tableWith,
	waitFor,
} from "./helpers";

async function postedEvent(response: Response): Promise<TableEvent> {
	expect(response.status).toBe(201);
	return (await response.json<{ event: TableEvent }>()).event;
}

const bodies = (events: TableEvent[] | undefined) => (events ?? []).map((event) => event.body);

describe("Conversa: POST /messages with channel conversation (FEED-03, D-05, D-08)", () => {
	it("takes messages from the GM and from a player while no chapter is open", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"]);
		const fromGm = await postedEvent(await postConversation(gm.token, tableId, { text: "Oi!" }));
		const fromPlayer = await postedEvent(
			await postConversation(players[0]!.token, tableId, { text: "Que horas hoje?" }),
		);
		expect(fromGm).toMatchObject({ type: "ooc", body: "Oi!", chapterNumber: null });
		expect(fromPlayer).toMatchObject({ type: "ooc", chapterNumber: null });
	});

	it("takes them with a chapter open too, still without a chapter", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
		for (const token of [gm.token, players[0]!.token]) {
			const event = await postedEvent(await postConversation(token, tableId, { text: "Dúvida" }));
			expect(event).toMatchObject({ type: "ooc", chapterNumber: null });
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
					message.events.some((event) => event.type === "ooc" && event.body === "Cheguei"),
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
		expect(story?.page.events.some((event) => event.type === "ooc")).toBe(false);
		// D-34: who created and who joined the table show here, never in a chapter.
		expect(conversation.events.map((event) => event.type)).toEqual([
			"table.created",
			"member.joined",
			"ooc",
			"ooc",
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
			type: "ooc",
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
		expect(conversation.events[0]!.body).toBe("mensagem 2");
		expect(conversation.events.at(-1)!.body).toBe(`mensagem ${FEED_PAGE_SIZE + 1}`);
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
