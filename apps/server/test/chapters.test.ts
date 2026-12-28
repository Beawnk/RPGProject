import { describe, expect, it } from "vitest";
import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
	feedPageSchema,
	PROTOCOL_VERSION,
	type ChapterList,
	type FeedPage,
	type OpenedChapter,
	type ServerMessage,
} from "@rpg/core";
import type { TableRoom } from "../src/rooms/TableRoom";
import {
	changeChapter,
	cmdId,
	connect,
	createGmTable,
	getChapterPage,
	insertEvents,
	numbered,
	openChapter,
	postStory,
	postWhisper,
	renameChapter,
	seatIdOf,
	snapshotOf,
	tableWith,
	waitFor,
	textOf,
} from "./helpers";

async function expectError(response: Response, status: number, error: string) {
	expect(response.status).toBe(status);
	expect(await response.json()).toEqual({ error });
}

async function opened(response: Response): Promise<OpenedChapter> {
	expect(response.status).toBe(201);
	return response.json<OpenedChapter>();
}

/** Raw rows of the room's chapters table (what the transaction left behind). */
function chapterRows(tableId: string) {
	return runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) =>
		state.storage.sql
			.exec<{ number: number; title: string | null; closed_at: number | null }>(
				"SELECT number, title, closed_at FROM chapters ORDER BY number",
			)
			.toArray(),
	);
}

/** The whole log of the room as [type, chapter], including what no page returns. */
function eventLog(tableId: string) {
	return runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) =>
		state.storage.sql
			.exec<{ type: string; chapter_number: number | null }>(
				"SELECT type, chapter_number FROM events ORDER BY seq",
			)
			.toArray()
			.map((row) => [row.type, row.chapter_number]),
	);
}

describe("POST /api/tables/:tableId/chapters (FEED-06, Phase 2 D-14 to D-16)", () => {
	it("lets the GM open Sessão 1 with an optional title", async () => {
		const { gm, tableId } = await tableWith(["Ana"]);
		const body = await opened(await openChapter(gm.token, tableId, { title: "  O porão " }));
		expect(body.number).toBe(1);
		expect(body.chapters.items).toEqual([
			{ number: 1, title: "O porão", openedAt: expect.any(Number), closedAt: null },
		]);
	});

	it("stores an empty title as no title, accepts 60 characters and refuses 61", async () => {
		const { gm, tableId } = await tableWith([]);
		const first = await opened(await openChapter(gm.token, tableId, { title: "" }));
		expect(first.chapters.items[0]!.title).toBeNull();
		const second = await opened(await openChapter(gm.token, tableId, { title: "a".repeat(60) }));
		expect(second.chapters.items[1]!.title).toBe("a".repeat(60));
		await expectError(
			await openChapter(gm.token, tableId, { title: "a".repeat(61) }),
			400,
			"invalid_input",
		);
	});

	it("opening 2 closes 1 and leaves exactly one chapter open", async () => {
		const { gm, tableId } = await tableWith([]);
		await opened(await openChapter(gm.token, tableId));
		const body = await opened(await openChapter(gm.token, tableId));
		expect(body.number).toBe(2);
		const rows = await chapterRows(tableId);
		expect(rows.map((row) => row.number)).toEqual([1, 2]);
		expect(rows.filter((row) => row.closed_at === null)).toEqual([
			expect.objectContaining({ number: 2 }),
		]);

		expect(await eventLog(tableId)).toEqual([
			["table.created", null],
			["chapter.opened", 1],
			["chapter.closed", 1],
			["chapter.opened", 2],
		]);
	});

	it("starts a clean chat: the Sessão 2 window has only its own rows, never chapter.opened (D-13)", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
		const post = async (text: string) =>
			expect((await postStory(gm.token, tableId, { type: "narration", text })).status).toBe(201);
		await post("Na sessão 1.");
		await opened(await openChapter(gm.token, tableId));

		for (const device of [gm, players[0]!]) {
			expect((await snapshotOf(device.token, tableId)).story).toEqual({
				chapterNumber: 2,
				page: {
					events: [],
					hasMoreBefore: false,
					hasMoreAfter: false,
					beforeCursor: null,
					afterCursor: null,
				},
			});
		}

		await post("Na sessão 2.");
		const snapshot = await snapshotOf(players[0]!.token, tableId);
		expect(snapshot.story?.page.events.map((e) => [textOf(e), e.chapterNumber])).toEqual([
			["Na sessão 2.", 2],
		]);
		expect(snapshot.conversation.events.map((e) => e.type)).toEqual([
			"table.created",
			"member.joined",
		]);
		expect(snapshot.headSeq).toBe((await eventLog(tableId)).length);
	});

	it("raises the revision by exactly 1 per opening; a repeated clientCmdId raises nothing", async () => {
		const { gm, tableId } = await tableWith([]);
		expect((await snapshotOf(gm.token, tableId)).chapters).toEqual({ revision: 0, items: [] });

		const clientCmdId = cmdId();
		const first = await opened(await openChapter(gm.token, tableId, { clientCmdId }));
		expect(first.chapters.revision).toBe(1);
		const retry = await opened(await openChapter(gm.token, tableId, { clientCmdId }));
		expect(retry.number).toBe(1);
		expect(retry.chapters.revision).toBe(1);
		expect(await chapterRows(tableId)).toHaveLength(1);

		const second = await opened(await openChapter(gm.token, tableId));
		expect(second.chapters.revision).toBe(2);
		expect((await snapshotOf(gm.token, tableId)).chapters.revision).toBe(2);
	});

	it("answers 403 forbidden to a player (Phase 2 D-19) and writes nothing", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"]);
		await expectError(await openChapter(players[0]!.token, tableId), 403, "forbidden");
		expect((await snapshotOf(gm.token, tableId)).chapters).toEqual({ revision: 0, items: [] });
	});

	it("refuses a story post without an open chapter with 409 no_open_chapter", async () => {
		const { gm, tableId } = await tableWith([]);
		await expectError(
			await postStory(gm.token, tableId, { type: "narration", text: "Ainda não." }),
			409,
			"no_open_chapter",
		);
	});

	it("pushes `chapters` to the sockets before the `events` frame of the opening", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
		const playerSocket = await connect(players[0]!.token, tableId);

		await opened(await openChapter(gm.token, tableId, { title: "A cripta" }));

		const isOpening = (m: ServerMessage) =>
			m.type === "events" && m.events.some((e) => e.type === "chapter.opened");
		await waitFor(() => playerSocket.messages.some(isOpening));
		const relevant = playerSocket.messages.filter((m) => m.type !== "presence");
		expect(relevant.map((m) => m.type)).toEqual(["chapters", "events"]);

		const chapters = relevant[0] as { chapters: ChapterList };
		expect(chapters.chapters.revision).toBe(2);
		expect(chapters.chapters.items.map((c) => [c.number, c.closedAt === null])).toEqual([
			[1, false],
			[2, true],
		]);
		const events = relevant[1] as Extract<ServerMessage, { type: "events" }>;
		expect(events.events.map((e) => [e.type, e.chapterNumber])).toEqual([
			["chapter.closed", 1],
			["chapter.opened", 2],
		]);
		playerSocket.ws.close(1000, "done");
	});

	it("never closes a chapter on its own: a story message keeps it open", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		expect(
			(await postStory(gm.token, tableId, { type: "narration", text: "Ainda aberta." })).status,
		).toBe(201);
		const rows = await chapterRows(tableId);
		expect(rows).toEqual([expect.objectContaining({ number: 1, closed_at: null })]);
	});
});

describe("POST /chapters/:number/close and /reopen (FEED-06, Phase 2 D-15, D-16, D-19)", () => {
	async function changed(response: Promise<Response>): Promise<ChapterList> {
		const answer = await response;
		expect(answer.status).toBe(200);
		return (await answer.json<{ chapters: ChapterList }>()).chapters;
	}

	it("the GM closes the session: the story stops and the end line is in the feed", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		const chapters = await changed(changeChapter(gm.token, tableId, 1, "close"));
		expect(chapters).toEqual({
			revision: 2,
			items: [
				{ number: 1, title: null, openedAt: expect.any(Number), closedAt: expect.any(Number) },
			],
		});
		await expectError(
			await postStory(gm.token, tableId, { type: "narration", text: "Tarde demais." }),
			409,
			"no_open_chapter",
		);
		const snapshot = await snapshotOf(gm.token, tableId);
		expect(snapshot.chapters).toEqual(chapters);
		expect(snapshot.story?.page.events).toEqual([
			expect.objectContaining({
				type: "chapter.closed",
				chapterNumber: 1,
				seatId: snapshot.mySeatId,
				createdAt: chapters.items[0]!.closedAt,
			}),
		]);
	});

	it("the GM reopens it: the story goes on and the earlier end line stays", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		await changed(changeChapter(gm.token, tableId, 1, "close"));
		const chapters = await changed(changeChapter(gm.token, tableId, 1, "reopen"));
		expect(chapters.revision).toBe(3);
		expect(chapters.items).toEqual([expect.objectContaining({ number: 1, closedAt: null })]);
		expect(
			(await postStory(gm.token, tableId, { type: "narration", text: "De volta." })).status,
		).toBe(201);
		const { story } = await snapshotOf(gm.token, tableId);
		expect(story?.page.events.map((e) => textOf(e) || e.type)).toEqual([
			"chapter.closed",
			"chapter.reopened",
			"De volta.",
		]);
	});

	it("reopens the last closed session, and refuses the one before it with 409", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		await opened(await openChapter(gm.token, tableId));
		// While Sessão 2 is open, and after it closed: Sessão 1 never comes back.
		for (const step of ["2 open", "2 closed"]) {
			if (step === "2 closed") await changed(changeChapter(gm.token, tableId, 2, "close"));
			const before = await snapshotOf(gm.token, tableId);
			await expectError(
				await changeChapter(gm.token, tableId, 1, "reopen"),
				409,
				"chapter_not_reopenable",
			);
			expect(await snapshotOf(gm.token, tableId), step).toEqual(before);
		}
		const chapters = await changed(changeChapter(gm.token, tableId, 2, "reopen"));
		expect(chapters.items.map((c) => c.closedAt === null)).toEqual([false, true]);
	});

	it("closing a closed session or reopening the open one writes nothing", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
		const socket = await connect(players[0]!.token, tableId);
		const unchanged = async (command: "close" | "reopen", number = 1) => {
			const { chapters } = await snapshotOf(gm.token, tableId);
			const log = await eventLog(tableId);
			const frames = socket.messages.filter((m) => m.type !== "presence").length;
			expect(await changed(changeChapter(gm.token, tableId, number, command))).toEqual(chapters);
			expect(await eventLog(tableId)).toEqual(log);
			expect(socket.messages.filter((m) => m.type !== "presence")).toHaveLength(frames);
		};
		await unchanged("reopen");
		await changed(changeChapter(gm.token, tableId, 1, "close"));
		await waitFor(() => socket.messages.some((m) => m.type === "events"));
		await unchanged("close");
		// An older closed session too, with the next one open.
		await opened(await openChapter(gm.token, tableId));
		await waitFor(() => socket.messages.filter((m) => m.type === "events").length === 2);
		await unchanged("close");
		await unchanged("reopen", 2);
		socket.ws.close(1000, "done");
	});

	it("answers 403 to a player and changes nothing (T-02-06-01)", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
		const ana = players[0]!.token;
		const open = await snapshotOf(gm.token, tableId);
		await expectError(await changeChapter(ana, tableId, 1, "close"), 403, "forbidden");
		expect(await snapshotOf(gm.token, tableId)).toEqual(open);

		await changed(changeChapter(gm.token, tableId, 1, "close"));
		const closed = await snapshotOf(gm.token, tableId);
		await expectError(await changeChapter(ana, tableId, 1, "reopen"), 403, "forbidden");
		// The permission comes before anything the answer could tell about the sessions.
		await expectError(await changeChapter(ana, tableId, 9, "close"), 403, "forbidden");
		expect(await snapshotOf(gm.token, tableId)).toEqual(closed);
	});

	it.each(["close", "reopen"] as const)(
		"%s answers 404 not_found for a number the table does not have, or that is not one",
		async (command) => {
			const { gm, tableId } = await tableWith([], { chapter: true });
			for (const number of [2, 0, "abc", "1.5", "01"]) {
				await expectError(
					await changeChapter(gm.token, tableId, number, command),
					404,
					"not_found",
				);
			}
		},
	);

	it("pushes `chapters` and then the event, for the end and for the reopening", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
		const socket = await connect(players[0]!.token, tableId);
		const frames = () => socket.messages.filter((m) => m.type !== "presence");

		await changed(changeChapter(gm.token, tableId, 1, "close"));
		await waitFor(() => frames().length === 2);
		await changed(changeChapter(gm.token, tableId, 1, "reopen"));
		await waitFor(() => frames().length === 4);

		expect(
			frames().map((m) =>
				m.type === "chapters"
					? [m.chapters.revision, m.chapters.items[0]!.closedAt === null]
					: m.type === "events" && m.events.map((e) => [e.type, e.chapterNumber]),
			),
		).toEqual([[2, false], [["chapter.closed", 1]], [3, true], [["chapter.reopened", 1]]]);
		socket.ws.close(1000, "done");
	});
});

describe("GET /chapters/:number/events (FEED-06, Phase 2 D-13)", () => {
	async function pageOf(response: Promise<Response>): Promise<FeedPage> {
		const answer = await response;
		expect(answer.status).toBe(200);
		return feedPageSchema.parse(await answer.json());
	}
	const bodies = (page: FeedPage) => page.events.map((event) => textOf(event) || event.type);

	it("reads an old session from its beginning or from its end, 50 rows at a time", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
		await insertEvents(tableId, numbered(await seatIdOf(gm.token, tableId), 60));
		await opened(await openChapter(gm.token, tableId));
		const ana = players[0]!.token;

		const start = await pageOf(getChapterPage(ana, tableId, 1, "?from=start"));
		expect(bodies(start)).toEqual(Array.from({ length: 50 }, (_, i) => `#${i + 1}`));
		expect(start).toMatchObject({
			hasMoreBefore: false,
			hasMoreAfter: true,
			beforeCursor: start.events[0]!.seq,
			afterCursor: start.events[49]!.seq,
		});

		const end = await pageOf(getChapterPage(ana, tableId, 1));
		// 60 messages and the closing: the last 50 rows start at #12.
		expect(bodies(end)[0]).toBe("#12");
		expect(bodies(end).slice(-2)).toEqual(["#60", "chapter.closed"]);
		expect(end).toMatchObject({ hasMoreBefore: true, hasMoreAfter: false });
	});

	it("exactly 50 rows are the whole session from both ends; 51 are not", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		const seatId = await seatIdOf(gm.token, tableId);
		await insertEvents(tableId, numbered(seatId, 50));
		for (const query of ["", "?from=start"]) {
			const whole = await pageOf(getChapterPage(gm.token, tableId, 1, query));
			expect(whole.events).toHaveLength(50);
			expect(whole).toMatchObject({ hasMoreBefore: false, hasMoreAfter: false });
		}
		await insertEvents(tableId, numbered(seatId, 1));
		const start = await pageOf(getChapterPage(gm.token, tableId, 1, "?from=start"));
		expect(start).toMatchObject({ hasMoreBefore: false, hasMoreAfter: true });
	});

	it("the page before the last 50: none at 50 rows, one row at 51 (Phase 2 D-13)", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		const seatId = await seatIdOf(gm.token, tableId);
		await insertEvents(tableId, numbered(seatId, 50));
		const whole = await pageOf(getChapterPage(gm.token, tableId, 1));
		expect(whole.hasMoreBefore).toBe(false);
		const nothing = await pageOf(
			getChapterPage(gm.token, tableId, 1, `?before=${whole.beforeCursor}`),
		);
		expect(nothing).toMatchObject({ events: [], hasMoreBefore: false, beforeCursor: null });

		await insertEvents(tableId, numbered(seatId, 1));
		const end = await pageOf(getChapterPage(gm.token, tableId, 1));
		expect(end).toMatchObject({ hasMoreBefore: true, hasMoreAfter: false });
		expect(bodies(end)[0]).toBe("#2");
		const older = await pageOf(getChapterPage(gm.token, tableId, 1, `?before=${end.beforeCursor}`));
		expect(bodies(older)).toEqual(["#1"]);
		expect(older).toMatchObject({ hasMoreBefore: false, hasMoreAfter: true });
	});

	it("the page after the first 50 follows the same rule", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		const seatId = await seatIdOf(gm.token, tableId);
		await insertEvents(tableId, numbered(seatId, 100));
		const start = await pageOf(getChapterPage(gm.token, tableId, 1, "?from=start"));
		const after = () => getChapterPage(gm.token, tableId, 1, `?after=${start.afterCursor}`);
		const last = await pageOf(after());
		expect(bodies(last)).toEqual(Array.from({ length: 50 }, (_, i) => `#${i + 51}`));
		expect(last).toMatchObject({ hasMoreBefore: true, hasMoreAfter: false });
		await insertEvents(tableId, numbered(seatId, 1));
		expect((await pageOf(after())).hasMoreAfter).toBe(true);
	});

	it("60 rows, 15 hidden from Bia: she gets one page and no hint of another (T-02-08-01)", async () => {
		const { gm, players, tableId } = await tableWith(["Ana", "Bia"], { chapter: true });
		const [ana, bia] = [players[0]!.token, players[1]!.token];
		const gmSeat = await seatIdOf(gm.token, tableId);
		const to = [await seatIdOf(ana, tableId)];
		const hidden = (count: number) =>
			numbered(gmSeat, count).map((row) => ({ ...row, body: "segredo", to }));
		// Hidden rows at both ends and in the middle.
		await insertEvents(tableId, [
			...hidden(5),
			...numbered(gmSeat, 20),
			...hidden(5),
			...numbered(gmSeat, 25),
			...hidden(5),
		]);
		for (const query of ["", "?from=start"]) {
			const page = await pageOf(getChapterPage(bia, tableId, 1, query));
			expect(page.events).toHaveLength(45);
			expect(bodies(page)).not.toContain("segredo");
			expect(page).toMatchObject({ hasMoreBefore: false, hasMoreAfter: false });
		}
		const forAna = await pageOf(getChapterPage(ana, tableId, 1));
		expect(forAna.events).toHaveLength(50);
		expect(forAna.hasMoreBefore).toBe(true);
	});

	it("a page next to a row never counts what is hidden past it", async () => {
		const { gm, players, tableId } = await tableWith(["Ana", "Bia"], { chapter: true });
		const bia = players[1]!.token;
		const gmSeat = await seatIdOf(gm.token, tableId);
		const to = [await seatIdOf(players[0]!.token, tableId)];
		const secret = { seatId: gmSeat, body: "segredo", to };
		await insertEvents(tableId, [secret, ...numbered(gmSeat, 100), secret]);

		const end = await pageOf(getChapterPage(bia, tableId, 1));
		const older = await pageOf(getChapterPage(bia, tableId, 1, `?before=${end.beforeCursor}`));
		expect(older.events).toHaveLength(50);
		expect(older.hasMoreBefore).toBe(false);
		const start = await pageOf(getChapterPage(bia, tableId, 1, "?from=start"));
		const newer = await pageOf(getChapterPage(bia, tableId, 1, `?after=${start.afterCursor}`));
		expect(newer.events).toHaveLength(50);
		expect(newer.hasMoreAfter).toBe(false);
	});

	it("walking the pages up and down gives every visible row once, in order", async () => {
		const { gm, players, tableId } = await tableWith(["Ana", "Bia"], { chapter: true });
		const bia = players[1]!.token;
		const gmSeat = await seatIdOf(gm.token, tableId);
		const to = [await seatIdOf(players[0]!.token, tableId)];
		// Every third row is hidden from Bia, so the pages never line up with the log.
		const rows = numbered(gmSeat, 180).map((row, i) => (i % 3 === 0 ? { ...row, to } : row));
		await insertEvents(tableId, rows);
		const visible = rows.filter((row) => !("to" in row)).map((row) => row.body);
		expect(visible).toHaveLength(120);

		const read = (query: string) => pageOf(getChapterPage(bia, tableId, 1, query));
		const up: FeedPage[] = [await read("")];
		while (up[0]!.hasMoreBefore) up.unshift(await read(`?before=${up[0]!.beforeCursor}`));
		expect(up.map((page) => page.events.length)).toEqual([20, 50, 50]);
		expect(up.flatMap(bodies)).toEqual(visible);

		const down: FeedPage[] = [await read("?from=start")];
		while (down.at(-1)!.hasMoreAfter) down.push(await read(`?after=${down.at(-1)!.afterCursor}`));
		expect(down.map((page) => page.events.length)).toEqual([50, 50, 20]);
		expect(down.flatMap(bodies)).toEqual(visible);
	});

	it("a whisper of an old session reaches who could read it then, and nobody else", async () => {
		const { gm, players, tableId } = await tableWith(["Ana", "Bia"], { chapter: true });
		const [ana, bia] = [players[0]!.token, players[1]!.token];
		const whisper = { channel: "story", type: "narration", text: "Só para Ana." } as const;
		const to = [await seatIdOf(ana, tableId)];
		expect((await postWhisper(gm.token, tableId, { ...whisper, to })).status).toBe(201);
		await opened(await openChapter(gm.token, tableId));

		for (const query of ["", "?from=start"]) {
			const read = async (token: string) =>
				bodies(await pageOf(getChapterPage(token, tableId, 1, query)));
			expect(await read(gm.token)).toEqual(["Só para Ana.", "chapter.closed"]);
			expect(await read(ana)).toEqual(["Só para Ana.", "chapter.closed"]);
			expect(await read(bia)).toEqual(["chapter.closed"]);
		}
	});

	it("holds no row of another session or of the Conversa", async () => {
		const { gm, tableId } = await tableWith(["Ana"], { chapter: true });
		await opened(await openChapter(gm.token, tableId));
		const text = "Na sessão 2.";
		expect((await postStory(gm.token, tableId, { type: "narration", text })).status).toBe(201);
		expect(bodies(await pageOf(getChapterPage(gm.token, tableId, 1)))).toEqual(["chapter.closed"]);
		expect(bodies(await pageOf(getChapterPage(gm.token, tableId, 2)))).toEqual([text]);
	});

	it("answers 404 not_found to a number the table does not have, or that is not one", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		for (const number of [2, 0, "abc", "1.5", "01"]) {
			await expectError(await getChapterPage(gm.token, tableId, number), 404, "not_found");
		}
	});

	it("answers 404 not_member to a device of another table, whatever the number", async () => {
		const { tableId } = await tableWith([], { chapter: true });
		const { gm: outsider } = await createGmTable("Dora", "Outra Mesa");
		for (const number of [1, 9]) {
			await expectError(await getChapterPage(outsider.token, tableId, number), 404, "not_member");
		}
	});

	it.each([
		"?from=end",
		"?from=",
		"?form=start",
		"?before=abc",
		"?before=",
		"?before=-1",
		"?after=1.5",
		"?after=9007199254740993",
		"?before=9&after=1",
		"?before=9&from=start",
	])("refuses %s with 400", async (query) => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		await expectError(await getChapterPage(gm.token, tableId, 1, query), 400, "invalid_input");
	});
});

describe("PATCH /chapters/:number (Phase 2 D-14, D-35)", () => {
	async function renamed(response: Promise<Response>): Promise<ChapterList> {
		const answer = await response;
		expect(answer.status).toBe(200);
		return (await answer.json<{ chapters: ChapterList }>()).chapters;
	}
	const titles = (list: ChapterList) => list.items.map((chapter) => chapter.title);

	it("changes the title of an open and of a closed session, and nothing else", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		await opened(await openChapter(gm.token, tableId, { title: "A cripta" }));
		const before = await snapshotOf(gm.token, tableId);
		const log = await eventLog(tableId);

		const first = await renamed(renameChapter(gm.token, tableId, 1, { title: "  O   porão " }));
		expect(titles(first)).toEqual(["O porão", "A cripta"]);
		expect(first.revision).toBe(before.chapters.revision + 1);
		const second = await renamed(renameChapter(gm.token, tableId, 2, { title: "A cripta fria" }));
		expect(titles(second)).toEqual(["O porão", "A cripta fria"]);
		expect(second.revision).toBe(before.chapters.revision + 2);

		// The title is only a label: no event, the same headSeq, the same dates.
		expect(await eventLog(tableId)).toEqual(log);
		const after = await snapshotOf(gm.token, tableId);
		expect(after.headSeq).toBe(before.headSeq);
		expect(after.chapters).toEqual({
			revision: second.revision,
			items: before.chapters.items.map((chapter, i) => ({
				...chapter,
				title: ["O porão", "A cripta fria"][i],
			})),
		});
	});

	it("an empty title goes back to none; 60 characters fit and 61 do not", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		const long = await renamed(renameChapter(gm.token, tableId, 1, { title: "a".repeat(60) }));
		expect(titles(long)).toEqual(["a".repeat(60)]);
		await expectError(
			await renameChapter(gm.token, tableId, 1, { title: "a".repeat(61) }),
			400,
			"invalid_input",
		);
		await expectError(await renameChapter(gm.token, tableId, 1, {}), 400, "invalid_input");
		expect((await snapshotOf(gm.token, tableId)).chapters).toEqual(long);
		expect(titles(await renamed(renameChapter(gm.token, tableId, 1, { title: "" })))).toEqual([
			null,
		]);
	});

	it("the title it already has changes nothing", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		const { chapters } = await snapshotOf(gm.token, tableId);
		expect(await renamed(renameChapter(gm.token, tableId, 1, { title: "" }))).toEqual(chapters);
	});

	it("answers 403 to a player and changes nothing (T-02-07-02)", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
		const { chapters } = await snapshotOf(gm.token, tableId);
		for (const number of [1, 9]) {
			await expectError(
				await renameChapter(players[0]!.token, tableId, number, { title: "Minha" }),
				403,
				"forbidden",
			);
		}
		expect((await snapshotOf(gm.token, tableId)).chapters).toEqual(chapters);
	});

	it("answers 404 not_found to a number the table does not have, or that is not one", async () => {
		const { gm, tableId } = await tableWith([], { chapter: true });
		for (const number of [2, 0, "abc"]) {
			await expectError(
				await renameChapter(gm.token, tableId, number, { title: "x" }),
				404,
				"not_found",
			);
		}
	});

	it("pushes the list to every socket, and no event frame", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
		const sockets = [await connect(gm.token, tableId), await connect(players[0]!.token, tableId)];
		const list = await renamed(renameChapter(gm.token, tableId, 1, { title: "O porão" }));
		// Something that comes after it, so "no event frame" is proven without waiting some time.
		expect((await postStory(gm.token, tableId, { type: "narration", text: "Oi." })).status).toBe(
			201,
		);
		for (const { ws, messages } of sockets) {
			await waitFor(() => messages.some((m) => m.type === "events"));
			expect(messages.filter((m) => m.type !== "presence")).toEqual([
				{ v: PROTOCOL_VERSION, type: "chapters", chapters: list },
				{
					v: PROTOCOL_VERSION,
					type: "events",
					events: [expect.objectContaining({ blocks: [{ type: "narration", text: "Oi." }] })],
				},
			]);
			ws.close(1000, "done");
		}
	});
});
