import { describe, expect, it } from "vitest";
import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { ChapterList, OpenedChapter, ServerMessage } from "@rpg/core";
import type { TableRoom } from "../src/rooms/TableRoom";
import {
	changeChapter,
	cmdId,
	connect,
	openChapter,
	postStory,
	snapshotOf,
	tableWith,
	waitFor,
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
		expect(snapshot.story?.page.events.map((e) => [e.body, e.chapterNumber])).toEqual([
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
		expect(story?.page.events.map((e) => e.body || e.type)).toEqual([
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
