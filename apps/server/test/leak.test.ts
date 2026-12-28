import { afterEach, describe, expect, it } from "vitest";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { Channel, TableEvent } from "@rpg/core";
import type { TableRoom } from "../src/rooms/TableRoom";
import {
	READ_PATHS,
	SeatRecorder,
	authed,
	call,
	checkReadPath,
	checkReadPaths,
	expectEditedExcerpt,
	secretsOf,
	cmdId,
	createDevice,
	createGmTable,
	createInvite,
	createRecovery,
	joinWith,
	openChapter,
	postConversation,
	postEdit,
	postReadCursor,
	postStory,
	postWhisper,
	previewInvite,
	seatIdOf,
	tableWith,
	ticketFor,
	waitFor,
	textOf,
	type WhisperScenario,
} from "./helpers";

/**
 * ACCS-06, Phase 2 D-26: what each device gets, byte by byte. A whisper carries a canary in each of
 * its blocks, its edit carries others (T-02-10-01), and so does the answer one of its people gives
 * it, which also quotes the edit (T-02.1-07-02). The test looks for all of them in the raw frames
 * and raw bodies of the GM, the recipients, a third player and the GM of another table. HTTP reads
 * come from READ_PATHS (helpers.ts).
 */

type Name = "Bea" | "Ana" | "Bia" | "Caio";

type Table = {
	tableId: string;
	seats: Record<Name, SeatRecorder>;
	seatIds: Record<Name, string>;
	/** Dora, GM of another table, connected to it. */
	outsider: SeatRecorder;
	everyone: SeatRecorder[];
};

let opened: SeatRecorder[] = [];
afterEach(() => {
	for (const seat of opened) seat.close();
	opened = [];
});

/** Fresh devices and a fresh table per scenario, so no rate limit bucket fills. All connected. */
async function setUpTable(): Promise<Table> {
	const { gm, players, tableId } = await tableWith(["Ana", "Bia", "Caio"], { chapter: true });
	const other = await createGmTable("Dora", "Outra Mesa");
	const recorder = (name: Name, token: string) => new SeatRecorder(name, token, tableId);
	const seats = {
		Bea: recorder("Bea", gm.token),
		Ana: recorder("Ana", players[0]!.token),
		Bia: recorder("Bia", players[1]!.token),
		Caio: recorder("Caio", players[2]!.token),
	};
	const outsider = new SeatRecorder("Dora", other.gm.token, other.tableId);
	const everyone = [...Object.values(seats), outsider];
	opened.push(...everyone);
	for (const seat of everyone) await seat.openSocket();
	const seatIds = {
		Bea: await seatIdOf(seats.Bea.token, tableId),
		Ana: await seatIdOf(seats.Ana.token, tableId),
		Bia: await seatIdOf(seats.Bia.token, tableId),
		Caio: await seatIdOf(seats.Caio.token, tableId),
	};
	return { tableId, seats, seatIds, outsider, everyone };
}

type Whisper = { channel: Channel; from: Name; to: Name[] };

const newCanary = (what: string) => `${what}-${crypto.randomUUID()}`;

/** The author edits the whisper `seq`, of one block or `two`; answers what the new text carries. */
async function editWhisper(author: SeatRecorder, tableId: string, seq: number, two = false) {
	const editCanary = newCanary("edit");
	const secondEditCanary = two ? newCanary("second-edit") : null;
	const texts = secondEditCanary === null ? [editCanary] : [editCanary, secondEditCanary];
	const answer = await author.record(
		"POST /messages/:seq/edits",
		postEdit(author.token, tableId, seq, { texts }),
		201,
	);
	const { event } = JSON.parse(answer) as { event: TableEvent };
	expect(event).toMatchObject({
		type: "message.edited",
		blocks: texts.map((text) => ({ text })),
		targetSeq: seq,
	});
	return { editCanary, secondEditCanary, afterEdit: event.seq };
}

/** `by`, one of the readers, answers the whisper `seq` to the seats in `to` (FEED-11). */
async function answerWhisper(
	by: SeatRecorder,
	tableId: string,
	{ channel, seq, to }: { channel: Channel; seq: number; to: string[] },
) {
	const replyCanary = newCanary("answer");
	const body = { text: replyCanary, to, replyTo: seq };
	const type = by.name === "Bea" ? "narration" : "speech";
	const answer = await by.record(
		"POST /messages (answer)",
		channel === "story"
			? postStory(by.token, tableId, { type, ...body })
			: postConversation(by.token, tableId, body),
		201,
	);
	const { event } = JSON.parse(answer) as { event: TableEvent };
	expect(textOf(event)).toBe(replyCanary);
	return { replyCanary, replySeq: event.seq };
}

/**
 * Sends the whisper, edits it and answers it, all by its own people, whose answers are the first
 * bodies checked. What a player whispers in the story is an action and a speech (FEED-10). `by`
 * answers: the first of the recipients, unless another device sits there.
 */
async function sendWhisper(
	table: Table,
	whisper: Whisper,
	by: SeatRecorder = table.seats[whisper.to[0]!],
): Promise<WhisperScenario> {
	const { tableId, seats, seatIds } = table;
	const { channel, from, to } = whisper;
	const author = seats[from];
	const two = channel === "story" && from !== "Bea";
	const canary = newCanary("canary");
	const secondCanary = two ? newCanary("second") : null;
	const recipients = to.map((name) => seatIds[name]);
	const answer = await author.record(
		"POST /messages (whisper)",
		secondCanary === null
			? postWhisper(author.token, tableId, {
					channel,
					type: "narration",
					to: recipients,
					text: canary,
				})
			: postStory(author.token, tableId, {
					blocks: [
						{ type: "action", text: canary },
						{ type: "speech", text: secondCanary },
					],
					to: recipients,
				}),
		201,
	);
	const { event } = JSON.parse(answer) as { event: TableEvent };
	expect(textOf(event)).toBe(two ? `${canary}\n${secondCanary}` : canary);
	const { seq } = event;
	const people = [from, ...to].filter((name) => name !== by.name);
	return {
		tableId,
		channel,
		chapterNumber: event.chapterNumber,
		seq,
		canary,
		secondCanary,
		...(await editWhisper(author, tableId, seq, two)),
		...(await answerWhisper(by, tableId, {
			channel,
			seq,
			to: people.map((name) => seatIds[name]),
		})),
		marker: newCanary("marker"),
		readers: [...new Set<string>(["Bea", from, ...to])],
	};
}

/** Every event a device got live, on every socket it opened. */
const liveEvents = ({ frames }: SeatRecorder): TableEvent[] =>
	frames
		.map((frame) => JSON.parse(frame) as { type: string; events?: TableEvent[] })
		.flatMap((message) => (message.type === "events" ? message.events! : []));

/**
 * Frames arrive in order, so once a socket got the public messages posted after the whisper, a
 * whisper that is not there was never sent: absence is proven without waiting some time. A reader
 * got each text in exactly one event, by its own blocks: the answer also carries the edit, as its
 * excerpt.
 */
async function checkFrames(table: Table, scenario: WhisperScenario): Promise<void> {
	const { seats, outsider, everyone } = table;
	const { marker, readers, tableId, replySeq } = scenario;
	// The GM posts for the table in both channels, so every window has the marker too.
	const gm = seats.Bea.token;
	expect((await postStory(gm, tableId, { type: "narration", text: marker })).status).toBe(201);
	expect((await postConversation(gm, tableId, { text: marker })).status).toBe(201);
	expect((await postConversation(outsider.token, outsider.tableId, { text: marker })).status).toBe(
		201,
	);
	for (const seat of everyone) {
		const expected = seat === outsider ? 1 : 2;
		for (const { rawFrames } of seat.sockets) {
			await waitFor(() => rawFrames.filter((raw) => raw.includes(marker)).length >= expected);
		}
		const mayRead = readers.includes(seat.name);
		const events = liveEvents(seat);
		for (const [what, text] of secretsOf(scenario)) {
			const where = `of ${seat.name} with the ${what}`;
			const copies = events.filter((event) => textOf(event).includes(text)).length;
			expect(copies, `live events ${where}`).toBe(mayRead ? 1 : 0);
			if (mayRead) continue;
			expect(
				seat.frames.filter((frame) => frame.includes(text)),
				`frames ${where}`,
			).toEqual([]);
		}
		if (mayRead) {
			const answer = events.find((event) => event.seq === replySeq);
			expectEditedExcerpt(`the live answer to ${seat.name}`, answer, scenario);
		}
	}
}

/** The last word: nothing an excluded device ever received holds any of the secret texts. */
function checkEverythingReceived({ everyone }: Table, scenario: WhisperScenario): void {
	const secrets = secretsOf(scenario).map(([, text]) => text);
	for (const seat of everyone) {
		if (scenario.readers.includes(seat.name)) continue;
		const received = [...seat.frames, ...seat.bodies].filter((raw) =>
			secrets.some((text) => raw.includes(text)),
		);
		expect(received, `everything ${seat.name} received`).toEqual([]);
	}
}

const SCENARIOS: { name: string; from: Name; to: Name[] }[] = [
	{ name: "GM to Ana", from: "Bea", to: ["Ana"] },
	{ name: "Ana to the GM", from: "Ana", to: ["Bea"] },
	{ name: "Ana to Bia, the GM not chosen", from: "Ana", to: ["Bia"] },
	{ name: "Ana to Bia and Caio", from: "Ana", to: ["Bia", "Caio"] },
];
const CHANNELS: Channel[] = ["story", "conversation"];
const MATRIX = CHANNELS.flatMap((channel) =>
	SCENARIOS.map((scenario) => ({ channel, ...scenario })),
);

describe("whisper leak matrix (ACCS-06, Phase 2 D-26)", () => {
	it.each(MATRIX)("$channel: $name", async (whisper) => {
		const table = await setUpTable();
		const scenario = await sendWhisper(table, whisper);
		await checkFrames(table, scenario);
		await checkReadPaths(table.everyone, scenario);
		checkEverythingReceived(table, scenario);
	});

	it.each(CHANNELS)(
		"%s: the same after the room hibernates with its sockets open",
		async (channel) => {
			const table = await setUpTable();
			const room = env.TABLE_ROOM.getByName(table.tableId);
			type Marked = TableRoom & { beforeEviction?: boolean };
			await runInDurableObject(room, (instance: TableRoom) => {
				(instance as Marked).beforeEviction = true;
			});
			await evictDurableObject(room);
			const scenario = await sendWhisper(table, { channel, from: "Ana", to: ["Bia"] });
			await checkFrames(table, scenario);
			// The object was really rebuilt: the sockets answered from their attachments.
			const rebuilt = await runInDurableObject(
				room,
				(instance: TableRoom) => (instance as Marked).beforeEviction === undefined,
			);
			expect(rebuilt).toBe(true);
			await evictDurableObject(room);
			await checkReadPaths(table.everyone, scenario);
			checkEverythingReceived(table, scenario);
		},
	);

	it("no other answer, and no new socket, carries it to an excluded device", async () => {
		const table = await setUpTable();
		const { tableId, seats, outsider } = table;
		const { code } = await createInvite(seats.Bea.token, tableId);
		const clientCmdId = cmdId();
		const canary = newCanary("canary");
		const to = [table.seatIds.Bia];
		const whisper = { type: "speech", text: canary, to, clientCmdId };
		const retry = () => postStory(seats.Ana.token, tableId, whisper);
		const first = JSON.parse(await seats.Ana.record("whisper", retry(), 201)) as unknown;
		// An idempotent retry gives the author the same event back, and nobody a second frame.
		expect(JSON.parse(await seats.Ana.record("retry", retry(), 201))).toEqual(first);

		// The edit goes to the same people, and it is stored as a whisper too.
		const { seq } = (first as { event: TableEvent }).event;
		const edited = await editWhisper(seats.Ana, tableId, seq);
		const toAna = { channel: "story" as const, seq, to: [table.seatIds.Ana] };
		const answered = await answerWhisper(seats.Bia, tableId, toAna);

		// The third player repeats the whisper's own clientCmdId: it is another seat's, so it is new.
		const { token } = seats.Caio;
		const replay = { type: "speech", text: "eco", clientCmdId };
		const echo = await seats.Caio.record("replay", postStory(token, tableId, replay), 201);
		expect(textOf((JSON.parse(echo) as { event: TableEvent }).event)).toBe("eco");

		for (const [seat, isMember] of [
			[seats.Caio, true],
			[outsider, false],
		] as const) {
			const auth = (init?: RequestInit) => authed(seat.token, init);
			const post = { method: "POST" };
			const member = (status: number) => (isMember ? status : 404);
			// Trying to edit it confirms nothing: 404, and nothing of the message.
			await seat.record("POST /edits", postEdit(seat.token, tableId, seq, { text: "eco" }), 404);
			await seat.record("GET /me/tables", call("/api/me/tables", auth()), 200);
			await seat.record("POST /ws-ticket", ticketFor(seat.token, tableId), member(200));
			await seat.record("GET /invite", call(`/api/tables/${tableId}/invite`, auth()), member(403));
			await seat.record(
				"POST /invite",
				call(`/api/tables/${tableId}/invite`, auth(post)),
				member(403),
			);
			await seat.record("POST /chapters", openChapter(seat.token, tableId), member(403));
			await seat.record("GET /preview", previewInvite(code), 200);
		}
		// The GM closes the session of the whisper: the chapter list and its events go to everyone.
		await seats.Bea.record("POST /chapters", openChapter(seats.Bea.token, tableId), 201);

		// A socket opened after the whisper starts with presence only: nothing is replayed to it.
		await seats.Caio.openSocket();
		const scenario: WhisperScenario = {
			tableId,
			channel: "story",
			chapterNumber: 1,
			seq,
			canary,
			secondCanary: null,
			...edited,
			...answered,
			marker: newCanary("marker"),
			readers: ["Bea", "Ana", "Bia"],
		};
		await checkFrames(table, scenario);
		checkEverythingReceived(table, scenario);
	});
});

describe("what a person has read is theirs alone (FEED-03, Phase 2 D-29, T-02-12-02)", () => {
	/**
	 * The cursor as a canary: a number that is nobody's seq, below the end of the log. Wherever it
	 * shows up in a raw body or frame, it is Ana's cursor.
	 */
	const CURSOR = 918_273_645;

	it("Ana's cursor is in her own reads, and in nothing any other seat receives, the GM included", async () => {
		const table = await setUpTable();
		const { tableId, seats, seatIds, everyone } = table;
		const whisper = await sendWhisper(table, { channel: "conversation", from: "Bea", to: ["Ana"] });
		const room = env.TABLE_ROOM.getByName(tableId);
		// A row far ahead, so the log ends after the canary.
		await runInDurableObject(room, (_room: TableRoom, state) => {
			state.storage.sql.exec(
				`INSERT INTO events (seq, type, seat_id, blocks, created_at) VALUES (?, 'message', ?, '[{"type":"ooc","text":"longe"}]', 1)`,
				CURSOR + 1000,
				seatIds.Bia,
			);
		});
		const answer = await seats.Ana.record(
			"POST /read-cursor",
			postReadCursor(seats.Ana.token, tableId, CURSOR),
			200,
		);
		expect(answer).toBe(JSON.stringify({ seq: CURSOR }));

		// The public marker comes after the cursor on every socket, and every read path runs over it.
		await checkFrames(table, whisper);
		await checkReadPaths(everyone, whisper);
		const holding = (raw: string[]) => raw.filter((text) => text.includes(String(CURSOR))).length;
		// Positive control: her answer, her snapshot and her two catch-ups, and no frame, not even hers.
		expect(holding(seats.Ana.bodies)).toBe(4);
		for (const seat of everyone) {
			expect(holding(seat.frames), `frames of ${seat.name}`).toBe(0);
			if (seat !== seats.Ana) expect(holding(seat.bodies), `answers to ${seat.name}`).toBe(0);
		}
		// The others still have their own, untouched.
		for (const name of ["Bea", "Bia", "Caio"] as const) {
			const own = seats[name].bodies.filter((body) => body.includes('"conversationCursor":0'));
			expect(own, `reads of ${name}`).toHaveLength(3);
		}
	});
});

describe("whispers after a seat moved to another device (ACCS-05, ACCS-06, Phase 2 D-22, D-26)", () => {
	/** A new device takes Ana's seat with a code from the GM. The old one stays as `old`. */
	async function moveAna(table: Table, device?: { token: string }) {
		const { tableId, seats, seatIds } = table;
		const old = new SeatRecorder("Ana, aparelho antigo", seats.Ana.token, tableId);
		const oldSocket = await old.openSocket();
		opened.push(old);
		const { code } = await createRecovery(seats.Bea.token, tableId, seatIds.Ana);
		const { token } = device ?? (await createDevice("Ana"));
		expect((await joinWith(token, code)).status).toBe(200);
		old.moved = true;
		await waitFor(() => oldSocket.closed.length > 0);
		expect(oldSocket.closed).toEqual([4001]);

		const ana = new SeatRecorder("Ana", token, tableId);
		opened.push(ana);
		await ana.openSocket();
		// The recorder of the old device leaves the table, so checkFrames does not wait for it.
		seats.Ana = ana;
		table.everyone = [...Object.values(seats), table.outsider];
		return old;
	}

	it.each(CHANNELS)(
		"%s: a new whisper to Ana reaches her new device and never the old one, live or read",
		async (channel) => {
			const table = await setUpTable();
			const old = await moveAna(table);
			const framesBefore = old.frames.length;

			const scenario = await sendWhisper(table, { channel, from: "Bea", to: ["Ana"] });
			await checkFrames(table, scenario);
			await checkReadPaths([...table.everyone, old], scenario);
			// Positive control: whoever has the seat now read the whisper on every path that has it: all
			// that cover it but the one that starts after its edit.
			const read = table.seats.Ana.bodies.filter((body) => body.includes(scenario.canary));
			const paths = READ_PATHS.filter((path) => path.covers(scenario) && !path.excerptOnly);
			expect(read).toHaveLength(paths.length);

			await old.record("POST /ws-ticket", ticketFor(old.token, table.tableId), 410);
			await old.record("GET /me/tables", call("/api/me/tables", authed(old.token)), 200);
			expect(old.frames).toHaveLength(framesBefore);
			checkEverythingReceived({ ...table, everyone: [...table.everyone, old] }, scenario);
		},
	);

	it("whispers sent to the seat it replaced stay with their author and the GM", async () => {
		const table = await setUpTable();
		const { tableId, seats, seatIds } = table;
		// Ana's new computer first joined with the group's invite: a seat of its own.
		const { code } = await createInvite(seats.Bea.token, tableId);
		const second = await createDevice("Ana nova");
		expect((await joinWith(second.token, code)).status).toBe(200);
		const anaSeat = seatIds.Ana;
		seatIds.Ana = await seatIdOf(second.token, tableId);
		const sitting = new SeatRecorder("Ana", second.token, tableId);
		const scenario = await sendWhisper(
			table,
			{ channel: "conversation", from: "Caio", to: ["Ana"] },
			sitting,
		);
		// Positive control: that seat could read it while somebody sat there, and answered it.
		const snapshot = await sitting.record(
			"GET /snapshot",
			call(`/api/tables/${tableId}/snapshot`, authed(second.token)),
			200,
		);
		for (const [, text] of secretsOf(scenario)) expect(snapshot).toContain(text);

		seatIds.Ana = anaSeat;
		const old = await moveAna(table, second);
		expect(await seatIdOf(second.token, tableId)).toBe(anaSeat);
		// The message's readers now: nobody sits in the seat it was sent to.
		const now = { ...scenario, readers: ["Bea", "Caio"] };
		const gm = seats.Bea.token;
		expect((await postStory(gm, tableId, { type: "narration", text: now.marker })).status).toBe(
			201,
		);
		expect((await postConversation(gm, tableId, { text: now.marker })).status).toBe(201);
		await checkReadPaths([...Object.values(seats), old], now);
	});
});

describe("the matrix itself cannot pass by failing", () => {
	const scenario: WhisperScenario = {
		tableId: "t1",
		channel: "story",
		chapterNumber: 1,
		seq: 9,
		canary: "alfa",
		secondCanary: "bravo",
		editCanary: "charlie",
		secondEditCanary: "delta",
		afterEdit: 10,
		replySeq: 11,
		replyCanary: "echo",
		marker: "marker",
		readers: ["Bea", "Ana"],
	};
	const reader = () => new SeatRecorder("Ana", "token", "t1");
	const third = () => new SeatRecorder("Caio", "token", "t1");
	const outsider = () => new SeatRecorder("Dora", "token", "t2");
	/** The answer to the whisper, quoting it as edited unless told otherwise. */
	const answer = (excerpt: string | null = "charlie “delta”") => ({
		seq: 11,
		blocks: [{ type: "speech", text: "echo" }],
		reply: excerpt === null ? null : { seq: 9, excerpt },
	});
	const SAID = "alfa bravo charlie delta";
	/** The body of a read: the public marker, some other words, and events. */
	const body = (words: string, ...events: object[]) =>
		JSON.stringify({ words: `marker ${words}`, events });
	/** A real path, chosen by its flag, with a fake answer. */
	const answering = (text: string, status = 200, flag?: "whisperOnly" | "excerptOnly") => ({
		...READ_PATHS.find((path) => (flag ? path[flag] : !path.whisperOnly && !path.excerptOnly))!,
		read: async () => new Response(text, { status }),
	});

	it.each([400, 429, 500])(
		"a %i to an excluded seat fails instead of reading as 'no leak'",
		async (status) => {
			await expect(checkReadPath(answering("{}", status), third(), scenario)).rejects.toThrow();
			await expect(checkReadPath(answering("{}", status), outsider(), scenario)).rejects.toThrow();
		},
	);

	it("an answer without the public marker fails for every seat", async () => {
		const unmarked = JSON.stringify({ words: SAID, events: [answer()] });
		await expect(checkReadPath(answering(unmarked), reader(), scenario)).rejects.toThrow("marker");
		await expect(checkReadPath(answering("{}"), third(), scenario)).rejects.toThrow("marker");
	});

	it.each([
		["the whisper", "bravo charlie delta", "holds the whisper"],
		["its second block", "alfa charlie delta", "holds the whisper's second block"],
	])("a reader that does not find %s fails", async (_what, words, error) => {
		const path = answering(body(words, answer()));
		await expect(checkReadPath(path, reader(), scenario)).rejects.toThrow(error);
	});

	it("a reader that does not find the edit, or the answer, fails too", async () => {
		const read = (text: string) => checkReadPath(answering(text), reader(), scenario);
		await expect(read(body("alfa bravo", answer(null)))).rejects.toThrow("holds the edit");
		await expect(read(body("alfa bravo charlie", answer(null)))).rejects.toThrow(
			"holds the edit's second block",
		);
		await expect(read(body(SAID))).rejects.toThrow("holds the answer");
	});

	it("the original in the same body never stands in for the excerpt of the answer", async () => {
		for (const excerpt of [null, "alfa “bravo”", "charlie"]) {
			const path = answering(body(SAID, answer(excerpt)));
			await expect(checkReadPath(path, reader(), scenario), String(excerpt)).rejects.toThrow(
				"quotes the edited text",
			);
		}
	});

	it("a path that does not cover the whisper needs only the marker", async () => {
		const path = { ...answering(body("")), covers: () => false };
		await checkReadPath(path, reader(), scenario);
	});

	it.each([
		["alfa", "leaks the whisper"],
		["bravo", "leaks the whisper's second block"],
		["charlie", "leaks the edit"],
		["delta", "leaks the edit's second block"],
		["echo", "leaks the answer"],
	])("'%s' in the answer of an excluded seat fails, whatever the status", async (word, error) => {
		await expect(checkReadPath(answering(body(word)), third(), scenario)).rejects.toThrow(error);
		await expect(checkReadPath(answering(word, 404), outsider(), scenario)).rejects.toThrow(error);
	});

	it("a device whose seat moved needs the exact 410, on every path", async () => {
		const old = () => Object.assign(reader(), { moved: true });
		await checkReadPath(answering('{"error":"seat_moved"}', 410), old(), scenario);
		await expect(checkReadPath(answering(body(SAID, answer())), old(), scenario)).rejects.toThrow();
		await expect(checkReadPath(answering("{}", 401), old(), scenario)).rejects.toThrow();
		await expect(
			checkReadPath(answering('{"error":"recovery_used"}', 410), old(), scenario),
		).rejects.toThrow("only that the seat moved");
	});

	it("the right answers pass", async () => {
		await checkReadPath(answering(body(SAID, answer())), reader(), scenario);
		await checkReadPath(answering(body("")), third(), scenario);
		await checkReadPath(answering('{"error":"not_member"}', 404), outsider(), scenario);
	});

	/** What comes after the edit, the one path with the excerpt and without the original. */
	const afterEdit = (...events: object[]) => answering(body("", ...events), 200, "excerptOnly");

	it("after the edit: a reader finds the answer with its excerpt, and the others the marker", async () => {
		await checkReadPath(afterEdit(answer()), reader(), scenario);
		await checkReadPath(afterEdit(), third(), scenario);
	});

	it("after the edit: a reader without the excerpt fails", async () => {
		await expect(checkReadPath(afterEdit(answer(null)), reader(), scenario)).rejects.toThrow(
			"holds the edit",
		);
		await expect(checkReadPath(afterEdit(), reader(), scenario)).rejects.toThrow();
	});

	it("after the edit: a reader who gets the original words fails", async () => {
		for (const word of ["alfa", "bravo"]) {
			const path = answering(body(word, answer()), 200, "excerptOnly");
			await expect(checkReadPath(path, reader(), scenario)).rejects.toThrow(
				"never holds the whisper",
			);
		}
	});

	it("after the edit: an excluded seat with the answer fails, with or without its excerpt", async () => {
		await expect(checkReadPath(afterEdit(answer()), third(), scenario)).rejects.toThrow(
			"leaks the edit",
		);
		await expect(checkReadPath(afterEdit(answer(null)), third(), scenario)).rejects.toThrow(
			"leaks the answer",
		);
	});

	/** The versions of the whisper, the one path about the whisper alone. */
	const versions = (text: string, status: number) => answering(text, status, "whisperOnly");

	it("the versions: a reader needs every text, with no marker to stand in for them", async () => {
		await checkReadPath(versions(SAID, 200), reader(), scenario);
		await expect(
			checkReadPath(versions("alfa bravo charlie", 200), reader(), scenario),
		).rejects.toThrow("holds the edit's second block");
		await expect(checkReadPath(versions("marker", 200), reader(), scenario)).rejects.toThrow(
			"holds the whisper",
		);
	});

	it("the versions never hold the answer", async () => {
		await expect(checkReadPath(versions(`${SAID} echo`, 200), reader(), scenario)).rejects.toThrow(
			"never holds the answer",
		);
	});

	it("the versions: anybody else gets the 404 of a seq that is not there, word for word", async () => {
		await checkReadPath(versions('{"error":"not_found"}', 404), third(), scenario);
		await checkReadPath(versions('{"error":"not_member"}', 404), outsider(), scenario);
		await expect(checkReadPath(versions("{}", 200), third(), scenario)).rejects.toThrow();
		await expect(checkReadPath(versions("{}", 403), third(), scenario)).rejects.toThrow();
		await expect(
			checkReadPath(versions('{"error":"forbidden"}', 404), third(), scenario),
		).rejects.toThrow("not there");
	});
});
