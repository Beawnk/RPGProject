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
	cmdId,
	createGmTable,
	createInvite,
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
	type ReadPath,
	type WhisperScenario,
} from "./helpers";

/**
 * ACCS-06, Phase 2 D-26: what each device gets, byte by byte. A whisper carries a canary, and its
 * edit carries another (T-02-10-01); the test looks for both in the raw frames and raw bodies of the GM, the recipients, a third player
 * and the GM of another table. HTTP reads come from READ_PATHS (helpers.ts).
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

/** The author edits the whisper `seq`; answers the canary the new text carries. */
async function editWhisper(author: SeatRecorder, tableId: string, seq: number): Promise<string> {
	const editCanary = `edit-${crypto.randomUUID()}`;
	const answer = await author.record(
		"POST /messages/:seq/edits",
		postEdit(author.token, tableId, seq, { text: editCanary }),
		201,
	);
	const { event } = JSON.parse(answer) as { event: TableEvent };
	expect(event).toMatchObject({ type: "message.edited", body: editCanary, targetSeq: seq });
	return editCanary;
}

/** Sends the whisper and edits it; its author's answers are the first bodies checked. */
async function sendWhisper(table: Table, whisper: Whisper): Promise<WhisperScenario> {
	const { tableId, seats, seatIds } = table;
	const canary = `canary-${crypto.randomUUID()}`;
	const author = seats[whisper.from];
	const answer = await author.record(
		"POST /messages (whisper)",
		postWhisper(author.token, tableId, {
			channel: whisper.channel,
			type: whisper.from === "Bea" ? "narration" : "speech",
			to: whisper.to.map((name) => seatIds[name]),
			text: canary,
		}),
		201,
	);
	const { event } = JSON.parse(answer) as { event: TableEvent };
	expect(event.body).toBe(canary);
	return {
		tableId,
		channel: whisper.channel,
		chapterNumber: event.chapterNumber,
		seq: event.seq,
		canary,
		editCanary: await editWhisper(author, tableId, event.seq),
		marker: `marker-${crypto.randomUUID()}`,
		readers: [...new Set<string>(["Bea", whisper.from, ...whisper.to])],
	};
}

/**
 * Frames arrive in order, so once a socket got the public messages posted after the whisper, a
 * whisper that is not there was never sent: absence is proven without waiting some time.
 */
async function checkFrames(table: Table, scenario: WhisperScenario): Promise<void> {
	const { seats, outsider, everyone } = table;
	const { marker, canary, editCanary, readers, tableId } = scenario;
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
		for (const [what, text] of [
			["whisper", canary],
			["edit", editCanary],
		] as const) {
			const copies = seat.frames.filter((frame) => frame.includes(text)).length;
			expect(copies, `frames of ${seat.name} with the ${what}`).toBe(
				readers.includes(seat.name) ? 1 : 0,
			);
		}
	}
}

/** The last word: nothing an excluded device ever received holds either canary. */
function checkEverythingReceived(
	{ everyone }: Table,
	{ canary, editCanary, readers }: WhisperScenario,
): void {
	for (const seat of everyone) {
		if (readers.includes(seat.name)) continue;
		const received = [...seat.frames, ...seat.bodies].filter(
			(raw) => raw.includes(canary) || raw.includes(editCanary),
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
		const canary = `canary-${crypto.randomUUID()}`;
		const to = [table.seatIds.Bia];
		const whisper = { type: "speech", text: canary, to, clientCmdId };
		const retry = () => postStory(seats.Ana.token, tableId, whisper);
		const first = JSON.parse(await seats.Ana.record("whisper", retry(), 201)) as unknown;
		// An idempotent retry gives the author the same event back, and nobody a second frame.
		expect(JSON.parse(await seats.Ana.record("retry", retry(), 201))).toEqual(first);

		// The edit goes to the same people, and it is stored as a whisper too.
		const { seq } = (first as { event: TableEvent }).event;
		const editCanary = await editWhisper(seats.Ana, tableId, seq);

		// The third player repeats the whisper's own clientCmdId: it is another seat's, so it is new.
		const { token } = seats.Caio;
		const replay = { type: "speech", text: "eco", clientCmdId };
		const echo = await seats.Caio.record("replay", postStory(token, tableId, replay), 201);
		expect((JSON.parse(echo) as { event: TableEvent }).event.body).toBe("eco");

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
			editCanary,
			marker: `marker-${crypto.randomUUID()}`,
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
				"INSERT INTO events (seq, type, seat_id, body, created_at) VALUES (?, 'ooc', ?, 'longe', 1)",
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
		// Positive control: her answer, her snapshot and her catch-up, and no frame, not even hers.
		expect(holding(seats.Ana.bodies)).toBe(3);
		for (const seat of everyone) {
			expect(holding(seat.frames), `frames of ${seat.name}`).toBe(0);
			if (seat !== seats.Ana) expect(holding(seat.bodies), `answers to ${seat.name}`).toBe(0);
		}
		// The others still have their own, untouched.
		for (const name of ["Bea", "Bia", "Caio"] as const) {
			const own = seats[name].bodies.filter((body) => body.includes('"conversationCursor":0'));
			expect(own, `reads of ${name}`).toHaveLength(2);
		}
	});
});

describe("the matrix itself cannot pass by failing", () => {
	const scenario: WhisperScenario = {
		tableId: "t1",
		channel: "story",
		chapterNumber: 1,
		seq: 9,
		canary: "canary",
		editCanary: "second",
		marker: "marker",
		readers: ["Bea", "Ana"],
	};
	const reader = () => new SeatRecorder("Ana", "token", "t1");
	const third = () => new SeatRecorder("Caio", "token", "t1");
	const outsider = () => new SeatRecorder("Dora", "token", "t2");
	/** The real path with a fake answer. */
	const answering = (body: string, status = 200): ReadPath => ({
		...READ_PATHS[0]!,
		read: async () => new Response(body, { status }),
	});

	it.each([400, 429, 500])(
		"a %i to an excluded seat fails instead of reading as 'no leak'",
		async (status) => {
			await expect(checkReadPath(answering("{}", status), third(), scenario)).rejects.toThrow();
			await expect(checkReadPath(answering("{}", status), outsider(), scenario)).rejects.toThrow();
		},
	);

	it("an answer without the public marker fails for every seat", async () => {
		await expect(checkReadPath(answering("canary second"), reader(), scenario)).rejects.toThrow(
			"marker",
		);
		await expect(checkReadPath(answering("{}"), third(), scenario)).rejects.toThrow("marker");
	});

	it("a reader that does not find the whisper fails, unless the path does not cover it", async () => {
		const path = answering("marker");
		await expect(checkReadPath(path, reader(), scenario)).rejects.toThrow("holds the whisper");
		await expect(checkReadPath(answering("marker canary"), reader(), scenario)).rejects.toThrow(
			"holds the edit",
		);
		await checkReadPath({ ...path, covers: () => false }, reader(), scenario);
	});

	it("the whisper in the answer of an excluded seat fails, whatever the status", async () => {
		await expect(checkReadPath(answering("marker canary"), third(), scenario)).rejects.toThrow(
			"leaks",
		);
		await expect(checkReadPath(answering("canary", 404), outsider(), scenario)).rejects.toThrow(
			"leaks",
		);
		await expect(checkReadPath(answering("marker second"), third(), scenario)).rejects.toThrow(
			"leaks the edit",
		);
	});

	it("the right answers pass", async () => {
		await checkReadPath(answering("marker canary second"), reader(), scenario);
		await checkReadPath(answering("marker"), third(), scenario);
		await checkReadPath(answering('{"error":"not_member"}', 404), outsider(), scenario);
	});

	/** The versions of the whisper, the one path about the whisper alone. */
	const versions = (body: string, status: number): ReadPath => ({
		...READ_PATHS.find((path) => path.whisperOnly)!,
		read: async () => new Response(body, { status }),
	});

	it("the versions: a reader needs both texts, with no marker to stand in for them", async () => {
		await checkReadPath(versions("canary second", 200), reader(), scenario);
		await expect(checkReadPath(versions("canary", 200), reader(), scenario)).rejects.toThrow(
			"holds the edit",
		);
		await expect(checkReadPath(versions("marker", 200), reader(), scenario)).rejects.toThrow(
			"holds the whisper",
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
