import { describe, expect, it } from "vitest";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
	MAX_QUOTE_CHARS,
	type CatchUpPage,
	type Channel,
	type FeedPage,
	type Snapshot,
	type StoredEvent,
	type TableEvent,
} from "@rpg/core";
import type { TableRoom } from "../src/rooms/TableRoom";
import {
	authed,
	call,
	changeChapter,
	cmdId,
	connect,
	getChapterPage,
	getConversationPage,
	getEvents,
	insertEvents,
	openChapter,
	postConversation,
	postEdit,
	postStory,
	seatIdOf,
	sleep,
	snapshotOf,
	tableWith,
	waitFor,
	type Client,
	type CreatedDevice,
} from "./helpers";

/** GM Bea, Ana, Bia and Caio, with Sessão 1 open and every seat id. */
async function setUp() {
	const { gm, players, tableId } = await tableWith(["Ana", "Bia", "Caio"], { chapter: true });
	const [ana, bia, caio] = players as [CreatedDevice, CreatedDevice, CreatedDevice];
	const tokens = { gm: gm.token, ana: ana.token, bia: bia.token, caio: caio.token };
	const seats = {
		gm: await seatIdOf(gm.token, tableId),
		ana: await seatIdOf(ana.token, tableId),
		bia: await seatIdOf(bia.token, tableId),
		caio: await seatIdOf(caio.token, tableId),
	};
	return { ...tokens, tokens, seats, tableId, room: env.TABLE_ROOM.getByName(tableId) };
}

async function eventOf(answer: Promise<Response>): Promise<TableEvent> {
	const response = await answer;
	expect(response.status).toBe(201);
	return (await response.json<{ event: TableEvent }>()).event;
}

/** Status and raw body, so two refusals are compared byte by byte. */
async function rawOf(answer: Promise<Response>): Promise<{ status: number; text: string }> {
	const response = await answer;
	return { status: response.status, text: await response.text() };
}

const storedCount = async (token: string, tableId: string) =>
	(await snapshotOf(token, tableId)).headSeq;

const framesWithEvents = ({ messages }: Client) => messages.filter((m) => m.type === "events");

describe("answering what cannot be answered (FEED-11, T-02.1-06-01)", () => {
	it("every reason gets the same bytes as a seq nobody used, stores nothing and sends no frame", async () => {
		const { gm, ana, bia, caio, seats, tableId } = await setUp();
		const said = (token: string, text: string, to: string[] = []) =>
			eventOf(postStory(token, tableId, { type: "speech", text, to }));
		const ofSessionOne = await said(ana, "Na primeira sessão.");
		expect((await openChapter(gm, tableId)).status).toBe(201);
		const hidden = await said(ana, "Só para a Bia.", [seats.bia]);
		const received = await said(ana, "Para o Caio.", [seats.caio]);
		const talk = await eventOf(postConversation(ana, tableId, { text: "Alguém aí?" }));
		const here = await said(ana, "Uma mensage.");
		const edit = await eventOf(postEdit(ana, tableId, here.seq, { text: "Uma mensagem." }));
		const { conversation, story } = await snapshotOf(caio, tableId);
		const created = conversation.events.find((event) => event.type === "table.created")!;
		// The end of Sessão 1 is a line of the system in a session.
		const page = await (await getChapterPage(caio, tableId, 1)).json<FeedPage>();
		const closed = page.events.find((event) => event.type === "chapter.closed")!;
		expect(story?.page.events.map((event) => event.seq)).not.toContain(hidden.seq);

		const before = await storedCount(gm, tableId);
		const sockets = [await connect(gm, tableId), await connect(bia, tableId)];
		const toStory = (replyTo: number) =>
			rawOf(postStory(caio, tableId, { type: "action", text: "Respondo.", replyTo }));
		const toConversation = (replyTo: number) =>
			rawOf(postConversation(caio, tableId, { text: "Respondo.", replyTo }));

		const control = await toStory(before + 1000);
		expect(control).toEqual({ status: 409, text: '{"error":"reply_unavailable"}' });
		for (const [what, answer] of [
			["a hidden whisper", () => toStory(hidden.seq)],
			["a whisper received, answered to everybody", () => toStory(received.seq)],
			["a line of the system", () => toStory(closed.seq)],
			["an edit", () => toStory(edit.seq)],
			["a message of another session", () => toStory(ofSessionOne.seq)],
			["a message of the Conversa, from the story", () => toStory(talk.seq)],
			["a message of the story, from the Conversa", () => toConversation(here.seq)],
			["a line of the Conversa", () => toConversation(created.seq)],
		] as const) {
			expect(await answer(), what).toEqual(control);
		}
		expect(await storedCount(gm, tableId)).toBe(before);
		await sleep(200);
		for (const socket of sockets) {
			expect(framesWithEvents(socket)).toEqual([]);
			socket.ws.close(1000, "done");
		}
		// The same person, the same second: what can be answered is.
		expect((await toStory(here.seq)).status).toBe(201);
		expect((await toConversation(talk.seq)).status).toBe(201);
	});

	it("needs `replyTo`, a positive whole number or null", async () => {
		const { ana, tableId } = await setUp();
		const before = await storedCount(ana, tableId);
		for (const replyTo of [undefined, 0, -1, "1", 1.5]) {
			const wrong = { status: 400, text: '{"error":"invalid_input"}' };
			const story = postStory(ana, tableId, { type: "action", text: "Oi.", replyTo });
			expect(await rawOf(story), String(replyTo)).toEqual(wrong);
			const talk = postConversation(ana, tableId, { text: "Oi.", replyTo });
			expect(await rawOf(talk), String(replyTo)).toEqual(wrong);
		}
		expect(await storedCount(ana, tableId)).toBe(before);
	});

	it("says that no session is open before anything about the original", async () => {
		const { gm, ana, tableId } = await setUp();
		const { seq } = await eventOf(postStory(ana, tableId, { type: "action", text: "Entro." }));
		expect((await changeChapter(gm, tableId, 1, "close")).status).toBe(200);
		for (const replyTo of [seq, seq + 1000]) {
			const answer = postStory(ana, tableId, { type: "action", text: "Saio.", replyTo });
			expect(await rawOf(answer)).toEqual({ status: 409, text: '{"error":"no_open_chapter"}' });
		}
	});
});

describe("answering a whisper (FEED-11, Phase 2.1 D-08, D-10, T-02.1-07-01)", () => {
	const WHISPER = "Só vocês dois.";

	it.each(["story", "conversation"] as const)(
		"%s: only with exactly the people of it; anything else is the refusal of a missing seq",
		async (channel) => {
			const { gm, ana, bia, seats, tableId } = await setUp();
			const post = (
				token: string,
				body: { text: string; to: string[]; replyTo?: number; clientCmdId?: string },
			) =>
				channel === "story"
					? postStory(token, tableId, { type: "action", ...body })
					: postConversation(token, tableId, body);
			const whisper = await eventOf(post(ana, { text: WHISPER, to: [seats.bia, seats.caio] }));

			const before = await storedCount(gm, tableId);
			const sockets = [await connect(gm, tableId), await connect(ana, tableId)];
			const answer = (to: string[], replyTo = whisper.seq) =>
				rawOf(post(bia, { text: "Entendi.", to, replyTo }));
			const missing = await answer([seats.ana, seats.caio], before + 1000);
			expect(missing).toEqual({ status: 409, text: '{"error":"reply_unavailable"}' });
			for (const [what, to] of [
				["the whole table", []],
				["one fewer, the recipient", [seats.ana]],
				["one fewer, the author", [seats.caio]],
				["one more: the GM", [seats.ana, seats.caio, seats.gm]],
				["the GM in place of one", [seats.ana, seats.gm]],
			] as const) {
				expect(await answer([...to]), what).toEqual(missing);
			}
			expect(await storedCount(gm, tableId)).toBe(before);

			const right = { text: "Entendi.", to: [seats.caio, seats.ana], clientCmdId: cmdId() };
			const stored = await eventOf(post(bia, { ...right, replyTo: whisper.seq }));
			expect(stored.audience).toEqual({ kind: "whisper", to: [seats.ana, seats.caio].sort() });
			expect(stored.reply).toEqual({
				seq: whisper.seq,
				seatId: seats.ana,
				excerpt: WHISPER,
				textSeq: whisper.seq,
			});
			expect(await storedCount(gm, tableId)).toBe(before + 1);
			// Frames arrive in order: one of a refused answer would come before this one.
			for (const socket of sockets) {
				await waitFor(() => framesWithEvents(socket).length > 0);
				const events = framesWithEvents(socket).flatMap((m) =>
					m.type === "events" ? m.events : [],
				);
				expect(events).toEqual([stored]);
				socket.ws.close(1000, "done");
			}
			// The same answer again, with the people in another order, is the stored one.
			const again = { ...right, to: [seats.ana, seats.caio], replyTo: whisper.seq };
			expect(await eventOf(post(bia, again))).toEqual(stored);
		},
	);

	it("a GM who overhears writes to everybody in it, and my own whisper goes to its recipients", async () => {
		const { gm, ana, seats, tableId } = await setUp();
		const { seq } = await eventOf(
			postStory(ana, tableId, { type: "speech", text: WHISPER, to: [seats.bia] }),
		);
		const narrate = (to: string[]) =>
			rawOf(postStory(gm, tableId, { type: "narration", text: "Alguém ouve.", to, replyTo: seq }));
		expect((await narrate([seats.ana])).status).toBe(409);
		expect((await narrate([seats.bia])).status).toBe(409);
		expect((await narrate([seats.ana, seats.bia])).status).toBe(201);
		const more = (to: string[]) =>
			rawOf(postStory(ana, tableId, { type: "speech", text: "Aliás…", to, replyTo: seq }));
		expect((await more([seats.bia, seats.gm])).status).toBe(409);
		expect((await more([seats.bia])).status).toBe(201);
	});

	it("a third player gets the refusal of a missing seq, whoever they write to, and nobody a frame", async () => {
		const { tokens, seats, tableId } = await setUp();
		const { ana, caio, gm } = tokens;
		const whisper = { type: "speech", text: WHISPER, to: [seats.bia] };
		const { seq } = await eventOf(postStory(ana, tableId, whisper));
		const before = await storedCount(gm, tableId);
		const sockets = await Promise.all(Object.values(tokens).map((t) => connect(t, tableId)));
		const answer = (to: string[], replyTo: number) =>
			rawOf(postStory(caio, tableId, { type: "speech", text: "Ouvi.", to, replyTo }));
		for (const to of [[], [seats.ana], [seats.bia], [seats.ana, seats.bia], [seats.gm]]) {
			const refused = await answer(to, seq);
			expect(refused).toEqual({ status: 409, text: '{"error":"reply_unavailable"}' });
			expect(refused).toEqual(await answer(to, before + 1000));
		}
		expect(await storedCount(gm, tableId)).toBe(before);
		// Sockets get everything in order, so a frame of a refused answer would be before this one.
		const marker = await eventOf(postStory(gm, tableId, { type: "narration", text: "Silêncio." }));
		for (const socket of sockets) {
			await waitFor(() => framesWithEvents(socket).length > 0);
			const events = framesWithEvents(socket).flatMap((m) => (m.type === "events" ? m.events : []));
			expect(events).toEqual([marker]);
			socket.ws.close(1000, "done");
		}
	});

	it("a public message may be answered in a whisper, to anybody", async () => {
		const { ana, bia, seats, tableId } = await setUp();
		const { seq } = await eventOf(postStory(ana, tableId, { type: "speech", text: "Oi?" }));
		const answer = await eventOf(
			postStory(bia, tableId, { type: "speech", text: "Psiu.", to: [seats.caio], replyTo: seq }),
		);
		expect(answer.audience).toEqual({ kind: "whisper", to: [seats.caio] });
		expect(answer.reply?.excerpt).toBe("“Oi?”");
	});
});

describe("repeating an answer (FEED-11, IN-03)", () => {
	it("gives the stored event back, also once the session closed; another reference is another message", async () => {
		const { gm, ana, bia, tableId } = await setUp();
		const first = await eventOf(postStory(ana, tableId, { type: "speech", text: "Oi?" }));
		const second = await eventOf(postStory(ana, tableId, { type: "speech", text: "Alô?" }));
		const clientCmdId = cmdId();
		const send = (replyTo: number | null) =>
			postStory(bia, tableId, { type: "speech", text: "Aqui!", replyTo, clientCmdId });
		const answer = await eventOf(send(first.seq));
		expect(answer.reply?.seq).toBe(first.seq);
		expect(await eventOf(send(first.seq))).toEqual(answer);
		for (const other of [second.seq, null]) {
			expect(await rawOf(send(other))).toEqual({
				status: 400,
				text: '{"error":"invalid_input"}',
			});
		}
		expect((await changeChapter(gm, tableId, 1, "close")).status).toBe(200);
		expect(await eventOf(send(first.seq))).toEqual(answer);
	});
});

describe("the excerpt (FEED-11, Phase 2.1 D-11)", () => {
	const action = (text: string) => ({ type: "action", text });
	const speech = (text: string) => ({ type: "speech", text });

	it.each([
		["a speech, between quotes", [speech("Tem alguém aí?")], "“Tem alguém aí?”"],
		["two blocks, joined by a space", [action("Paro."), speech("Oi?")], "Paro. “Oi?”"],
		["line breaks, as spaces", [action("Um.\n\nDois.\nTrês.")], "Um. Dois. Três."],
		[
			"a long text, cut with …",
			[action("a".repeat(MAX_QUOTE_CHARS + 1))],
			`${"a".repeat(MAX_QUOTE_CHARS - 1)}…`,
		],
		[
			"emojis, never cut in half",
			[action("🎲".repeat(MAX_QUOTE_CHARS + 1))],
			`${"🎲".repeat(MAX_QUOTE_CHARS - 1)}…`,
		],
	])("%s", async (_what, blocks, excerpt) => {
		const { ana, bia, seats, tableId } = await setUp();
		const { seq } = await eventOf(postStory(ana, tableId, { blocks }));
		const answer = await eventOf(
			postStory(bia, tableId, { type: "action", text: "Respondo.", replyTo: seq }),
		);
		expect(answer.reply).toEqual({ seq, seatId: seats.ana, excerpt, textSeq: seq });
	});

	it("an answer to an answer quotes only that one's own text", async () => {
		const { ana, bia, gm, tableId } = await setUp();
		const first = await eventOf(postConversation(ana, tableId, { text: "Que horas?" }));
		const second = await eventOf(
			postConversation(bia, tableId, { text: "Às oito.", replyTo: first.seq }),
		);
		const third = await eventOf(
			postConversation(gm, tableId, { text: "Combinado.", replyTo: second.seq }),
		);
		expect(third.reply).toMatchObject({ seq: second.seq, excerpt: "Às oito." });
	});
});

/**
 * Every read that brings events, by the channel whose rows it holds. As they came, never through a
 * schema: it would drop a key that must not be there.
 */
const READS: {
	name: string;
	channels: Channel[];
	events: (token: string, tableId: string) => Promise<TableEvent[]>;
}[] = [
	{
		name: "snapshot",
		channels: ["story", "conversation"],
		events: async (token, tableId) => {
			const answer = await call(`/api/tables/${tableId}/snapshot`, authed(token));
			const { story, conversation } = await answer.json<Snapshot>();
			return [...(story?.page.events ?? []), ...conversation.events];
		},
	},
	...["", "?from=start", `?before=${Number.MAX_SAFE_INTEGER}`, "?after=1"].map((query) => ({
		name: `chapter page ${query}`,
		channels: ["story" as const],
		events: async (token: string, tableId: string) =>
			(await (await getChapterPage(token, tableId, 1, query)).json<FeedPage>()).events,
	})),
	{
		name: "Conversa page",
		channels: ["conversation"],
		events: async (token, tableId) => {
			const query = `?before=${Number.MAX_SAFE_INTEGER}`;
			const answer = await getConversationPage(token, tableId, query);
			return (await answer.json<FeedPage>()).events;
		},
	},
	{
		name: "catch-up",
		channels: ["story", "conversation"],
		events: async (token, tableId) =>
			(await (await getEvents(token, tableId, 0)).json<CatchUpPage>()).events,
	},
];

const CHANNELS: Channel[] = ["story", "conversation"];

describe("the original edited after the answer (FEED-11, T-02.1-06-04)", () => {
	it.each(CHANNELS)(
		"%s: every read brings the new excerpt, and live only the edit is sent",
		async (channel) => {
			const { ana, bia, caio, seats, tableId } = await setUp();
			const say = (token: string, text: string, replyTo: number | null = null) =>
				eventOf(
					channel === "story"
						? postStory(token, tableId, { type: "action", text, replyTo })
						: postConversation(token, tableId, { text, replyTo }),
				);
			const original = await say(ana, "Abro a prota.");
			const answer = await say(bia, "Espera!", original.seq);
			expect(answer.reply?.excerpt).toBe("Abro a prota.");

			const socket = await connect(caio, tableId);
			await eventOf(postEdit(ana, tableId, original.seq, { text: "Abro a prto." }));
			const edit = await eventOf(postEdit(ana, tableId, original.seq, { text: "Abro a porta." }));
			await waitFor(() => framesWithEvents(socket).length >= 2);
			await sleep(200);
			const sent = framesWithEvents(socket).flatMap((m) => (m.type === "events" ? m.events : []));
			expect(sent.map((event) => [event.type, event.targetSeq])).toEqual([
				["message.edited", original.seq],
				["message.edited", original.seq],
			]);
			socket.ws.close(1000, "done");

			for (const { name, events } of READS.filter((read) => read.channels.includes(channel))) {
				const found = (await events(caio, tableId)).find((event) => event.seq === answer.seq);
				expect(found?.reply, name).toEqual({
					seq: original.seq,
					seatId: seats.ana,
					excerpt: "Abro a porta.",
					textSeq: edit.seq,
				});
			}
		},
	);
});

describe("a public answer to a whisper, which no command writes (T-02.1-06-02, T-02.1-06-03)", () => {
	const SECRET = "Só a Bia ouve.";
	const withoutSeq = (event: TableEvent) => JSON.stringify({ ...event, seq: 0 });

	it.each(CHANNELS)(
		"%s: who never got the whisper gets a common message, live, in every read and after the room slept",
		async (channel) => {
			const { tokens, seats, tableId, room } = await setUp();
			const chapter = channel === "story" ? 1 : null;
			const { headSeq } = await snapshotOf(tokens.gm, tableId);
			const said = { seatId: seats.bia, body: "Entendi.", chapter };
			const [whisperSeq, commonSeq, answerSeq] = [headSeq + 1, headSeq + 2, headSeq + 3];
			await insertEvents(tableId, [
				{ seatId: seats.ana, body: SECRET, chapter, to: [seats.bia] },
				said,
				{ ...said, replyTo: whisperSeq },
			]);

			function check(name: string, events: TableEvent[], who: string) {
				const common = events.find((event) => event.seq === commonSeq)!;
				const answer = events.find((event) => event.seq === answerSeq)!;
				expect(common.reply, `${name}, ${who}`).toBeNull();
				if (who === "caio") {
					expect(withoutSeq(answer), `${name}, ${who}`).toBe(withoutSeq(common));
					expect(JSON.stringify(events)).not.toContain(SECRET);
				} else {
					expect(answer.reply, `${name}, ${who}`).toEqual({
						seq: whisperSeq,
						seatId: seats.ana,
						excerpt: SECRET,
						textSeq: whisperSeq,
					});
				}
			}

			const stored = (seq: number, replyTo: number | null): StoredEvent => ({
				seq,
				type: "message",
				seatId: seats.bia,
				blocks: [{ type: chapter === null ? "ooc" : "narration", text: "Entendi." }],
				createdAt: 1,
				chapterNumber: chapter,
				audience: { kind: "table" },
				targetSeq: null,
				replyTo,
			});
			for (const [who, token] of Object.entries(tokens)) {
				const socket = await connect(token, tableId);
				await runInDurableObject(room, (instance: TableRoom) => {
					const exit = instance as unknown as { fanOutEvents(events: StoredEvent[]): void };
					exit.fanOutEvents([stored(commonSeq, null), stored(answerSeq, whisperSeq)]);
				});
				await waitFor(() => framesWithEvents(socket).length > 0);
				const [frame] = framesWithEvents(socket);
				check("live", frame?.type === "events" ? frame.events : [], who);
				socket.ws.close(1000, "done");
			}

			const reads = READS.filter((read) => read.channels.includes(channel));
			for (const slept of [false, true]) {
				if (slept) await evictDurableObject(room);
				for (const { name, events } of reads) {
					for (const [who, token] of Object.entries(tokens)) {
						check(slept ? `${name} after the room slept` : name, await events(token, tableId), who);
					}
				}
			}
		},
	);
});
