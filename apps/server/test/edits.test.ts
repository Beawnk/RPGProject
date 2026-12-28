import { describe, expect, it } from "vitest";
import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
	applyEdits,
	FEED_PAGE_SIZE,
	feedPageSchema,
	MAX_VERSIONS,
	versionsSchema,
	type FeedPage,
	type TableEvent,
} from "@rpg/core";
import type { TableRoom } from "../src/rooms/TableRoom";
import {
	changeChapter,
	cmdId,
	connect,
	createDevice,
	getChapterPage,
	getConversationPage,
	getVersions,
	insertEvents,
	numbered,
	openChapter,
	postConversation,
	postEdit,
	postStory,
	postWhisper,
	seatIdOf,
	snapshotOf,
	tableWith,
	waitFor,
	textOf,
	type CreatedDevice,
} from "./helpers";

/** GM Bea, Ana, Bia and Caio, with Sessão 1 open. */
async function setUp() {
	const { gm, players, tableId } = await tableWith(["Ana", "Bia", "Caio"], { chapter: true });
	const [ana, bia, caio] = players as [CreatedDevice, CreatedDevice, CreatedDevice];
	return { gm, ana, bia, caio, tableId };
}

async function eventOf(answer: Promise<Response>): Promise<TableEvent> {
	const response = await answer;
	expect(response.status).toBe(201);
	return (await response.json<{ event: TableEvent }>()).event;
}

async function expectError(answer: Promise<Response>, status: number, error: string) {
	const response = await answer;
	expect(response.status).toBe(status);
	expect(await response.json()).toEqual({ error });
}

const action = (token: string, tableId: string, text = "Abro a prota.") =>
	eventOf(postStory(token, tableId, { type: "action", text }));

/** Every row of the log about a message: itself and its edits, as stored. */
function rowsAbout(tableId: string, seq: number): Promise<Record<string, unknown>[]> {
	return runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) =>
		state.storage.sql
			.exec("SELECT * FROM events WHERE seq = ? OR target_seq = ? ORDER BY seq", seq, seq)
			.toArray(),
	);
}

/** Many edits, through the room itself: the route's budget of 60 per minute is not the point. */
async function editMany(tableId: string, { deviceId }: CreatedDevice, seqs: number[], text = "v") {
	const room = env.TABLE_ROOM.getByName(tableId);
	for (const [i, seq] of seqs.entries()) {
		const raw = { texts: [`${text}${i + 1}`], clientCmdId: cmdId() };
		const result = await room.editMessage(deviceId, seq, raw, Date.now());
		expect(result.ok).toBe(true);
	}
}

async function chapterPage(token: string, tableId: string, query = "", number = 1) {
	const response = await getChapterPage(token, tableId, number, query);
	expect(response.status).toBe(200);
	return feedPageSchema.parse(await response.json());
}

const isEdit = (event: TableEvent) => event.type === "message.edited";
const rows = (page: FeedPage | undefined) => (page?.events ?? []).filter((e) => !isEdit(e));
const edits = (page: FeedPage | undefined) => (page?.events ?? []).filter(isEdit);
const texts = (page: FeedPage | undefined) => applyEdits(page?.events ?? []).map(textOf);
const seqs = (events: TableEvent[]) => events.map((event) => event.seq);

describe("POST /messages/:seq/edits (FEED-05, Phase 2 D-09 to D-12)", () => {
	it("the author changes a story message: a new event, and the original as it was", async () => {
		const { ana, tableId } = await setUp();
		const original = await action(ana.token, tableId);
		const [before] = await rowsAbout(tableId, original.seq);
		const edit = await eventOf(
			postEdit(ana.token, tableId, original.seq, { text: "  Abro a porta.\r\nDevagar. " }),
		);
		expect(edit).toEqual({
			...original,
			seq: original.seq + 1,
			type: "message.edited",
			blocks: [{ type: "action", text: "Abro a porta.\nDevagar." }],
			createdAt: expect.any(Number) as number,
			targetSeq: original.seq,
		});
		const after = await rowsAbout(tableId, original.seq);
		expect(after).toHaveLength(2);
		expect(after[0]).toEqual(before);
		expect(after[0]).toMatchObject({
			type: "message",
			blocks: JSON.stringify([{ type: "action", text: "Abro a prota." }]),
			target_seq: null,
		});
	});

	it("the author changes narration, speech and the Conversa, more than once", async () => {
		const { gm, ana, tableId } = await setUp();
		const narration = await eventOf(
			postStory(gm.token, tableId, { type: "narration", text: "Chove." }),
		);
		const speech = await eventOf(postStory(ana.token, tableId, { type: "speech", text: "Oi" }));
		const ooc = await eventOf(postConversation(ana.token, tableId, { text: "Qe horas?" }));
		await eventOf(postEdit(gm.token, tableId, narration.seq, { text: "Chove forte." }));
		await eventOf(postEdit(ana.token, tableId, speech.seq, { text: "Olá" }));
		const edit = await eventOf(postEdit(ana.token, tableId, ooc.seq, { text: "Que horas?" }));
		expect(edit.chapterNumber).toBeNull();
		await eventOf(postEdit(ana.token, tableId, ooc.seq, { text: "Que horas hoje?" }));

		const { story, conversation } = await snapshotOf(gm.token, tableId);
		expect(texts(story?.page)).toEqual(["Chove forte.", "Olá"]);
		expect(texts(conversation).at(-1)).toBe("Que horas hoje?");
		// Only the newest edit of each message travels; the others stay in the log.
		expect(edits(conversation)).toHaveLength(1);
		expect(await rowsAbout(tableId, ooc.seq)).toHaveLength(3);
	});

	it("reaches everybody at the table live, once", async () => {
		const { gm, ana, bia, tableId } = await setUp();
		const original = await action(ana.token, tableId);
		const clients = [await connect(gm.token, tableId), await connect(bia.token, tableId)];
		const edit = await eventOf(
			postEdit(ana.token, tableId, original.seq, { text: "Abro a porta." }),
		);
		for (const { messages, ws } of clients) {
			const received = () => messages.flatMap((m) => (m.type === "events" ? m.events : []));
			await waitFor(() => received().length > 0);
			expect(received()).toEqual([edit]);
			ws.close();
		}
	});

	it("nobody edits what somebody else wrote, not even the GM", async () => {
		const { gm, ana, bia, tableId } = await setUp();
		const story = await action(ana.token, tableId);
		const ooc = await eventOf(postConversation(ana.token, tableId, { text: "Oi" }));
		for (const { seq } of [story, ooc]) {
			for (const { token } of [gm, bia]) {
				await expectError(postEdit(token, tableId, seq, { text: "X" }), 403, "not_author");
			}
			expect(await rowsAbout(tableId, seq)).toHaveLength(1);
		}
	});

	it("a closed session refuses the edit, and a reopened one takes it again; the Conversa always does", async () => {
		const { gm, ana, tableId } = await setUp();
		const story = await action(ana.token, tableId);
		const ooc = await eventOf(postConversation(ana.token, tableId, { text: "Oi" }));
		const edit = () => postEdit(ana.token, tableId, story.seq, { text: "Abro a porta." });

		expect((await changeChapter(gm.token, tableId, 1, "close")).status).toBe(200);
		await expectError(edit(), 409, "chapter_closed");
		await eventOf(postEdit(ana.token, tableId, ooc.seq, { text: "Oi!" }));

		expect((await changeChapter(gm.token, tableId, 1, "reopen")).status).toBe(200);
		await eventOf(edit());

		// Another session open does not open the old one.
		expect((await openChapter(gm.token, tableId)).status).toBe(201);
		await expectError(edit(), 409, "chapter_closed");
	});

	it("refuses system lines, session lines and an edit as the target", async () => {
		const { gm, ana, tableId } = await setUp();
		const mine = await action(ana.token, tableId);
		const edit = await eventOf(postEdit(ana.token, tableId, mine.seq, { text: "Abro." }));
		const { conversation } = await snapshotOf(gm.token, tableId);
		const created = conversation.events.find((event) => event.type === "table.created")!;
		await expectError(
			postEdit(gm.token, tableId, created.seq, { text: "X" }),
			400,
			"invalid_input",
		);
		await expectError(postEdit(ana.token, tableId, edit.seq, { text: "X" }), 400, "invalid_input");
		expect((await changeChapter(gm.token, tableId, 1, "close")).status).toBe(200);
		const { story } = await snapshotOf(gm.token, tableId);
		const closed = story!.page.events.find((event) => event.type === "chapter.closed")!;
		await expectError(postEdit(gm.token, tableId, closed.seq, { text: "X" }), 400, "invalid_input");
	});

	it("a retry gives the same event back, stores nothing and tells nobody again", async () => {
		const { gm, ana, tableId } = await setUp();
		const original = await action(ana.token, tableId);
		const client = await connect(gm.token, tableId);
		const send = () => postEdit(ana.token, tableId, original.seq, body);
		const body = { text: "Abro a porta.", clientCmdId: cmdId() };
		const first = await eventOf(send());
		expect(await eventOf(send())).toEqual(first);
		// Also after the session closed: the answer that was lost is still the answer.
		expect((await changeChapter(gm.token, tableId, 1, "close")).status).toBe(200);
		expect(await eventOf(send())).toEqual(first);
		expect(await rowsAbout(tableId, original.seq)).toHaveLength(2);
		await waitFor(() => client.rawFrames.some((frame) => frame.includes("chapter.closed")));
		const copies = client.rawFrames.filter((frame) => frame.includes("message.edited"));
		expect(copies).toHaveLength(1);
		client.ws.close();
	});

	it("a clientCmdId already used for something else is refused, and stores nothing (IN-03)", async () => {
		const { ana, tableId } = await setUp();
		const used = cmdId();
		const message = { type: "action", text: "Um.", clientCmdId: used };
		const first = await eventOf(postStory(ana.token, tableId, message));
		const second = await action(ana.token, tableId, "Dois.");
		// Used by a message, with the very same text.
		const sameText = { text: "Um.", clientCmdId: used };
		await expectError(postEdit(ana.token, tableId, first.seq, sameText), 400, "invalid_input");

		// Used by an edit: another text, another message, or a new post.
		const body = { text: "Um!", clientCmdId: cmdId() };
		await eventOf(postEdit(ana.token, tableId, first.seq, body));
		const other = { ...body, text: "Um?" };
		await expectError(postEdit(ana.token, tableId, first.seq, other), 400, "invalid_input");
		await expectError(postEdit(ana.token, tableId, second.seq, body), 400, "invalid_input");
		await expectError(
			postStory(ana.token, tableId, { type: "action", ...body }),
			400,
			"invalid_input",
		);
		expect(await rowsAbout(tableId, first.seq)).toHaveLength(2);
		expect(await rowsAbout(tableId, second.seq)).toHaveLength(1);
	});

	it("takes only the texts: any other field is refused (T-02-10-01)", async () => {
		const { ana, tableId } = await setUp();
		const { seq } = await action(ana.token, tableId);
		for (const extra of [
			{ to: [] },
			{ type: "speech" },
			{ blocks: [{ type: "speech", text: "Oi" }] },
			{ channel: "story" },
			{ audience: "table" },
		]) {
			await expectError(
				postEdit(ana.token, tableId, seq, { text: "Oi", ...extra }),
				400,
				"invalid_input",
			);
		}
		expect(await rowsAbout(tableId, seq)).toHaveLength(1);
	});

	it("takes 8,000 characters, refuses 8,001 and a text with nothing to see", async () => {
		const { ana, tableId } = await setUp();
		const { seq } = await action(ana.token, tableId);
		const edit = (text: string) => postEdit(ana.token, tableId, seq, { text });
		expect(textOf(await eventOf(edit("a".repeat(8000))))).toHaveLength(8000);
		for (const text of ["a".repeat(8001), "", " \n ", "\u200B"]) {
			await expectError(edit(text), 400, "invalid_input");
		}
	});

	it("a whisper: its edit keeps the audience, and the GM who only overhears cannot edit it", async () => {
		const { gm, ana, bia, tableId } = await setUp();
		const to = [await seatIdOf(bia.token, tableId)];
		const whisper = await eventOf(
			postWhisper(ana.token, tableId, { channel: "story", type: "speech", to, text: "pssiu" }),
		);
		const edit = await eventOf(postEdit(ana.token, tableId, whisper.seq, { text: "psiu" }));
		expect(edit.audience).toEqual({ kind: "whisper", to });
		for (const { token } of [gm, bia]) {
			await expectError(postEdit(token, tableId, whisper.seq, { text: "X" }), 403, "not_author");
			expect(texts((await snapshotOf(token, tableId)).story?.page)).toEqual(["psiu"]);
		}
	});

	it("a hidden message answers exactly like one that does not exist (T-02-10-03)", async () => {
		const { ana, bia, caio, tableId } = await setUp();
		const to = [await seatIdOf(bia.token, tableId)];
		const whisper = await eventOf(
			postWhisper(ana.token, tableId, { channel: "story", type: "speech", to, text: "pssiu" }),
		);
		const edit = await eventOf(postEdit(ana.token, tableId, whisper.seq, { text: "psiu" }));
		const targets = [whisper.seq, edit.seq, 9999, 0, "abc", "-1", "1.5", "9007199254740992"];
		for (const target of targets) {
			await expectError(postEdit(caio.token, tableId, target, { text: "X" }), 404, "not_found");
		}
		const stranger = await createDevice("Dora");
		for (const target of [whisper.seq, 9999]) {
			await expectError(
				postEdit(stranger.token, tableId, target, { text: "X" }),
				404,
				"not_member",
			);
		}
		expect(await rowsAbout(tableId, whisper.seq)).toHaveLength(2);
	});

	it("shares the message budget of 60 per minute per device (T-02-10-05)", async () => {
		const { ana, tableId } = await setUp();
		const statuses: number[] = [];
		for (let i = 0; i < 61; i++) {
			statuses.push((await postEdit(ana.token, tableId, 9999, { text: "X" })).status);
		}
		expect(statuses.slice(0, 60).every((status) => status === 404)).toBe(true);
		expect(statuses[60]).toBe(429);
	});
});

describe("edits in the pages (RESEARCH Pitfall 4)", () => {
	it("60 edits after 50 messages: the table still opens on those 50, each with its text now", async () => {
		const { gm, ana, tableId } = await setUp();
		const seat = await seatIdOf(gm.token, tableId);
		const { headSeq } = await snapshotOf(ana.token, tableId);
		await insertEvents(tableId, numbered(seat, FEED_PAGE_SIZE));
		const first = headSeq + 1;
		// Every message once and the first ten twice.
		const targets = Array.from({ length: 60 }, (_, i) => first + (i % FEED_PAGE_SIZE));
		await editMany(tableId, gm, targets);

		const { story } = await snapshotOf(ana.token, tableId);
		const page = story!.page;
		expect(seqs(rows(page))).toEqual(numbered(seat, 50).map((_, i) => first + i));
		expect(edits(page)).toHaveLength(50);
		expect(texts(page)).toEqual(numbered(seat, 50).map((_, i) => `v${i < 10 ? 51 + i : i + 1}`));
		expect(page).toMatchObject({
			hasMoreBefore: false,
			hasMoreAfter: false,
			beforeCursor: first,
			afterCursor: first + 49,
		});
		expect(seqs(page.events)).toEqual(seqs(page.events).sort((a, b) => a - b));
	});

	it("one message more and hasMoreBefore says so, whatever the number of edits", async () => {
		const { gm, ana, tableId } = await setUp();
		const seat = await seatIdOf(gm.token, tableId);
		const { headSeq } = await snapshotOf(ana.token, tableId);
		await insertEvents(tableId, numbered(seat, FEED_PAGE_SIZE + 1));
		await editMany(tableId, gm, [headSeq + 1, headSeq + 5]);
		const page = await chapterPage(ana.token, tableId);
		expect(rows(page)).toHaveLength(50);
		expect(page).toMatchObject({ hasMoreBefore: true, beforeCursor: headSeq + 2 });
		// The edit of the message left out waits for its page.
		expect(edits(page).map((event) => event.targetSeq)).toEqual([headSeq + 5]);
		const older = await chapterPage(ana.token, tableId, `?before=${page.beforeCursor}`);
		expect(texts(older)).toEqual(["v1"]);
		expect(older.hasMoreBefore).toBe(false);
	});

	it("an old page shows the text of an edit made after 60 newer messages", async () => {
		const { gm, ana, tableId } = await setUp();
		const seat = await seatIdOf(gm.token, tableId);
		const old = await action(ana.token, tableId);
		await insertEvents(tableId, numbered(seat, 60));
		await eventOf(postEdit(ana.token, tableId, old.seq, { text: "Abro a porta." }));
		const last = await chapterPage(gm.token, tableId);
		expect(edits(last)).toEqual([]);
		const older = await chapterPage(gm.token, tableId, `?before=${last.beforeCursor}`);
		expect(texts(older)[0]).toBe("Abro a porta.");
	});

	it("from=start and then after: a late edit neither repeats nor skips a message", async () => {
		const { gm, ana, tableId } = await setUp();
		const seat = await seatIdOf(gm.token, tableId);
		const { headSeq } = await snapshotOf(ana.token, tableId);
		await insertEvents(tableId, numbered(seat, 120));
		const third = headSeq + 3;
		await editMany(tableId, gm, [third], "tarde ");

		const pages = [await chapterPage(ana.token, tableId, "?from=start")];
		while (pages.at(-1)!.hasMoreAfter) {
			const cursor = pages.at(-1)!.afterCursor;
			pages.push(await chapterPage(ana.token, tableId, `?after=${cursor}`));
			expect(pages.length).toBeLessThan(5);
		}
		expect(pages.map((page) => page.afterCursor)).toEqual([50, 100, 120].map((n) => headSeq + n));
		expect(pages.flatMap((page) => seqs(rows(page)))).toEqual(
			numbered(seat, 120).map((_, i) => headSeq + 1 + i),
		);
		expect(texts(pages[0])[2]).toBe("tarde 1");
		expect(pages.slice(1).flatMap(edits)).toEqual([]);
	});

	it("the Conversa: the end and an older page bring the newest text, and edits take no place", async () => {
		const { gm, ana, tableId } = await setUp();
		const seat = await seatIdOf(gm.token, tableId);
		const ooc = await eventOf(postConversation(ana.token, tableId, { text: "Qe horas?" }));
		await insertEvents(tableId, numbered(seat, 50, null));
		await editMany(tableId, ana, [ooc.seq, ooc.seq], "Que horas ");
		const { conversation } = await snapshotOf(gm.token, tableId);
		expect(rows(conversation)).toHaveLength(50);
		expect(edits(conversation)).toEqual([]);
		const response = await getConversationPage(
			gm.token,
			tableId,
			`?before=${conversation.beforeCursor}`,
		);
		const older = feedPageSchema.parse(await response.json());
		expect(texts(older).at(-1)).toBe("Que horas 2");
		expect(edits(older)).toHaveLength(1);
	});
});

describe("the edit of a message of several blocks (FEED-10, Phase 2.1 D-05)", () => {
	const blocks = [
		{ type: "action" as const, text: "Aceno." },
		{ type: "speech" as const, text: "Oi, tem algem?" },
		{ type: "action" as const, text: "Entro." },
	];
	const texts = ["Aceno.", "Oi, tem alguém?", "Entro devagar."];
	const edited = blocks.map(({ type }, i) => ({ type, text: texts[i]! }));

	it("changes only the texts: the order, the types and the number stay", async () => {
		const { gm, ana, tableId } = await setUp();
		const original = await eventOf(postStory(ana.token, tableId, { blocks }));
		const [before] = await rowsAbout(tableId, original.seq);
		const edit = await eventOf(postEdit(ana.token, tableId, original.seq, { texts }));
		expect(edit).toMatchObject({ type: "message.edited", targetSeq: original.seq });
		expect(edit.blocks).toEqual(edited);

		const stored = await rowsAbout(tableId, original.seq);
		expect(stored).toHaveLength(2);
		expect(stored[0]).toEqual(before);
		// `reply_to_seq` is the original's alone, and `body` is of the messages of before.
		expect(stored[1]).toMatchObject({ reply_to_seq: null, body: "" });

		const [current] = applyEdits((await snapshotOf(gm.token, tableId)).story!.page.events);
		expect(current).toMatchObject({ seq: original.seq, type: "message", blocks: edited });

		const response = await getVersions(gm.token, tableId, original.seq);
		const { versions } = versionsSchema.parse(await response.json());
		expect(versions.map((version) => version.blocks)).toEqual([blocks, edited]);
	});

	it("refuses one text fewer, one more, and any word about the blocks, and stores nothing", async () => {
		const { ana, tableId } = await setUp();
		const { seq } = await eventOf(postStory(ana.token, tableId, { blocks }));
		for (const body of [
			{ texts: texts.slice(0, 2) },
			{ texts: [...texts, "Mais uma."] },
			{ texts: ["Aceno.", " ", "Entro."] },
			{ texts: ["a".repeat(4000), "a".repeat(4000), "a"] },
			{ texts: [] },
			{ texts, blocks: edited },
			{ texts, type: "speech" },
			{ texts: undefined, blocks: edited },
		]) {
			await expectError(postEdit(ana.token, tableId, seq, body), 400, "invalid_input");
		}
		expect(await rowsAbout(tableId, seq)).toHaveLength(1);
	});

	it("a wrong number of texts says nothing to who may not edit it", async () => {
		const { gm, ana, bia, caio, tableId } = await setUp();
		const to = [await seatIdOf(bia.token, tableId)];
		const { seq } = await eventOf(postStory(ana.token, tableId, { blocks, to }));
		const body = { texts: ["X"] };
		await expectError(postEdit(caio.token, tableId, seq, body), 404, "not_found");
		await expectError(postEdit(gm.token, tableId, seq, body), 403, "not_author");
		expect(await rowsAbout(tableId, seq)).toHaveLength(1);
	});

	it("a retry answers the same edit; the same id with the texts in another order is refused", async () => {
		const { ana, tableId } = await setUp();
		const { seq } = await eventOf(postStory(ana.token, tableId, { blocks }));
		const clientCmdId = cmdId();
		const first = await eventOf(postEdit(ana.token, tableId, seq, { texts, clientCmdId }));
		expect(await eventOf(postEdit(ana.token, tableId, seq, { texts, clientCmdId }))).toEqual(first);
		const reversed = { texts: [...texts].reverse(), clientCmdId };
		await expectError(postEdit(ana.token, tableId, seq, reversed), 400, "invalid_input");
		expect(await rowsAbout(tableId, seq)).toHaveLength(2);
	});
});

describe("GET /messages/:seq/versions (FEED-05, Phase 2 D-10)", () => {
	async function versionsOf(token: string, tableId: string, seq: number) {
		const response = await getVersions(token, tableId, seq);
		expect(response.status).toBe(200);
		return versionsSchema.parse(await response.json()).versions;
	}

	it("every text of the message, oldest first, the same for everybody at the table", async () => {
		const { gm, ana, bia, tableId } = await setUp();
		const original = await action(ana.token, tableId, "Um.");
		const other = await action(ana.token, tableId, "Outra.");
		const second = await eventOf(postEdit(ana.token, tableId, original.seq, { text: "Dois." }));
		await eventOf(postEdit(ana.token, tableId, other.seq, { text: "Outra!" }));
		const third = await eventOf(postEdit(ana.token, tableId, original.seq, { text: "Três." }));
		for (const { token } of [gm, ana, bia]) {
			expect(await versionsOf(token, tableId, original.seq)).toEqual(
				[original, second, third].map(({ seq, blocks, createdAt }) => ({
					seq,
					blocks,
					createdAt,
				})),
			);
		}
	});

	it("a message never edited has one", async () => {
		const { gm, ana, tableId } = await setUp();
		const { seq, createdAt } = await eventOf(postConversation(ana.token, tableId, { text: "Oi" }));
		expect(await versionsOf(gm.token, tableId, seq)).toEqual([
			{ seq, blocks: [{ type: "ooc", text: "Oi" }], createdAt },
		]);
	});

	it("still opens with the session closed, because it only reads", async () => {
		const { gm, ana, bia, tableId } = await setUp();
		const { seq } = await action(ana.token, tableId, "Um.");
		await eventOf(postEdit(ana.token, tableId, seq, { text: "Dois." }));
		expect((await changeChapter(gm.token, tableId, 1, "close")).status).toBe(200);
		const texts = (await versionsOf(bia.token, tableId, seq)).map(textOf);
		expect(texts).toEqual(["Um.", "Dois."]);
	});

	it("a whisper: its recipient and the GM who was not chosen read it; a third player gets the answer of a seq that does not exist (T-02-11-02)", async () => {
		const { gm, ana, bia, caio, tableId } = await setUp();
		const to = [await seatIdOf(bia.token, tableId)];
		const whisper = (text: string) =>
			eventOf(postWhisper(ana.token, tableId, { channel: "story", type: "speech", to, text }));
		const untouched = await whisper("intacto");
		const edited = await whisper("pssiu");
		const edit = await eventOf(postEdit(ana.token, tableId, edited.seq, { text: "psiu" }));

		for (const { token } of [gm, ana, bia]) {
			const texts = (await versionsOf(token, tableId, edited.seq)).map(textOf);
			expect(texts).toEqual(["pssiu", "psiu"]);
		}
		/** All a client can tell answers apart by. */
		const answer = async (token: string, seq: number | string) => {
			const response = await getVersions(token, tableId, seq);
			return {
				status: response.status,
				headers: [...response.headers].sort(),
				body: await response.text(),
			};
		};
		const missing = await answer(caio.token, 9999);
		expect(missing).toMatchObject({ status: 404, body: '{"error":"not_found"}' });
		for (const seq of [untouched.seq, edited.seq, edit.seq]) {
			expect(await answer(caio.token, seq)).toEqual(missing);
		}
	});

	it("what is not a message has no versions, and says no more than that", async () => {
		const { gm, ana, tableId } = await setUp();
		const mine = await action(ana.token, tableId);
		const edit = await eventOf(postEdit(ana.token, tableId, mine.seq, { text: "Abro." }));
		const { conversation } = await snapshotOf(gm.token, tableId);
		const created = conversation.events.find((event) => event.type === "table.created")!;
		for (const seq of [created.seq, edit.seq, 0, "abc", "-1", "1.5", "9007199254740992"]) {
			await expectError(getVersions(gm.token, tableId, seq), 404, "not_found");
		}
		const stranger = await createDevice("Dora");
		for (const seq of [mine.seq, 9999]) {
			await expectError(getVersions(stranger.token, tableId, seq), 404, "not_member");
		}
	});

	it("at most MAX_VERSIONS: the original and its newest edits (T-02-11-03)", async () => {
		const { gm, ana, tableId } = await setUp();
		const { seq } = await action(ana.token, tableId, "original");
		await editMany(tableId, ana, Array<number>(MAX_VERSIONS + 5).fill(seq));
		const versions = await versionsOf(gm.token, tableId, seq);
		expect(versions).toHaveLength(MAX_VERSIONS);
		expect(versions[0]).toMatchObject({ seq, blocks: [{ text: "original" }] });
		expect(textOf(versions[1]!)).toBe("v7");
		expect(textOf(versions.at(-1)!)).toBe(`v${MAX_VERSIONS + 5}`);
		// The ones left out are still stored.
		expect(await rowsAbout(tableId, seq)).toHaveLength(MAX_VERSIONS + 6);
	});
});
