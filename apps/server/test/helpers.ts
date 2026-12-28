import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { expect } from "vitest";
import {
	catchUpPageSchema,
	PROTOCOL_VERSION,
	textsOf,
	type CatchUpPage,
	type Channel,
	type MessageType,
	type ServerMessage,
	type FeedPage,
	type Snapshot,
	type TableEvent,
} from "@rpg/core";
import type { TableRoom } from "../src/rooms/TableRoom";

let ipCounter = 0;
/** A distinct client IP per call, so normal tests never share a rate-limit bucket. */
export function nextIp(): string {
	ipCounter += 1;
	return `10.${(ipCounter >> 16) & 255}.${(ipCounter >> 8) & 255}.${ipCounter & 255}`;
}

/**
 * Calls the real Worker entry (exports.default.fetch) with a path under the test origin.
 * Sends a fresh `cf-connecting-ip` unless the request sets one (the rate-limit test does).
 */
export function call(path: string, init?: RequestInit): Promise<Response> {
	const request = new Request(`https://rpgmesa.test${path}`, init);
	if (!request.headers.has("cf-connecting-ip")) request.headers.set("cf-connecting-ip", nextIp());
	return exports.default.fetch(request);
}

export function json(body: unknown, headers: Record<string, string> = {}): RequestInit {
	return {
		method: "POST",
		headers: { "Content-Type": "application/json", ...headers },
		body: JSON.stringify(body),
	};
}

export function authed(token: string, init: RequestInit = {}): RequestInit {
	return {
		...init,
		headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
	};
}

export type CreatedDevice = { deviceId: string; displayName: string; token: string };

export async function createDevice(displayName: string): Promise<CreatedDevice> {
	const response = await call("/api/devices", json({ displayName }));
	if (response.status !== 201) throw new Error(`createDevice failed: ${response.status}`);
	return response.json<CreatedDevice>();
}

let counter = 0;
/** A valid clientCmdId (16..64 chars of [A-Za-z0-9_-]) that is unique within the run. */
export function cmdId(): string {
	counter += 1;
	return `cmd_${Date.now().toString(36)}_${counter.toString().padStart(6, "0")}`;
}

export async function createTable(
	token: string,
	name: string,
	clientCmdId = cmdId(),
): Promise<Response> {
	return call("/api/tables", authed(token, json({ name, clientCmdId })));
}

/** Creates a device and a table it masters; returns the GM device and the table id. */
export async function createGmTable(
	gmName = "Bea",
	tableName = "A Sala Escura",
): Promise<{ gm: CreatedDevice; tableId: string }> {
	const gm = await createDevice(gmName);
	const response = await createTable(gm.token, tableName);
	if (response.status !== 201) throw new Error(`createTable failed: ${response.status}`);
	const { tableId } = await response.json<{ tableId: string }>();
	return { gm, tableId };
}

export type CreatedInvite = { code: string; createdAt: number; expiresAt: number };

export function postInvite(token: string, tableId: string): Promise<Response> {
	return call(`/api/tables/${tableId}/invite`, authed(token, { method: "POST" }));
}

export async function createInvite(token: string, tableId: string): Promise<CreatedInvite> {
	const response = await postInvite(token, tableId);
	if (response.status !== 201) throw new Error(`createInvite failed: ${response.status}`);
	return response.json<CreatedInvite>();
}

export function joinWith(token: string, code: string): Promise<Response> {
	return call(`/api/invites/${encodeURIComponent(code)}/join`, authed(token, { method: "POST" }));
}

export function previewInvite(code: string, ip?: string): Promise<Response> {
	return call(
		`/api/invites/${encodeURIComponent(code)}/preview`,
		ip ? { headers: { "cf-connecting-ip": ip } } : undefined,
	);
}

/** The same preview with this device's token, as the app sends it once it has an identity. */
export function previewAs(token: string, code: string): Promise<Response> {
	return call(`/api/invites/${encodeURIComponent(code)}/preview`, authed(token));
}

/** GET, POST (new code) or DELETE (cancel) the recovery code of a seat (ACCS-05). */
export function seatRecovery(
	token: string,
	tableId: string,
	seatId: string,
	method: "GET" | "POST" | "DELETE" = "GET",
): Promise<Response> {
	return call(`/api/tables/${tableId}/seats/${seatId}/recovery`, authed(token, { method }));
}

/** The GM makes a recovery code for this seat. It is redeemed with joinWith, like an invite. */
export async function createRecovery(
	gmToken: string,
	tableId: string,
	seatId: string,
): Promise<CreatedInvite> {
	const response = await seatRecovery(gmToken, tableId, seatId, "POST");
	if (response.status !== 201) throw new Error(`createRecovery failed: ${response.status}`);
	return response.json<CreatedInvite>();
}

export function ticketFor(token: string, tableId: string): Promise<Response> {
	return call(`/api/tables/${tableId}/ws-ticket`, authed(token, { method: "POST" }));
}

export async function getTicket(token: string, tableId: string): Promise<string> {
	const response = await ticketFor(token, tableId);
	expect(response.status).toBe(200);
	return (await response.json<{ ticket: string }>()).ticket;
}

/** The socket request of a page that speaks `version`, or that declares none (null). */
export function upgrade(
	tableId: string,
	ticket: string,
	version: number | string | null = PROTOCOL_VERSION,
): Promise<Response> {
	const query = new URLSearchParams({ t: ticket });
	if (version !== null) query.set("v", String(version));
	return call(`/api/tables/${tableId}/ws?${query}`, {
		headers: { Upgrade: "websocket" },
	});
}

/**
 * An accepted client socket plus every protocol message it has received so far. Plain-text
 * frames that are not JSON (the heartbeat's "pong") go to `texts`. `rawFrames` holds every frame
 * exactly as it arrived, for the leak test (Phase 2 D-26), and `closed` the code of each close
 * frame the server sent.
 */
export type Client = {
	ws: WebSocket;
	messages: ServerMessage[];
	texts: string[];
	rawFrames: string[];
	closed: number[];
};

/** Opens the table's live socket the way the app does (ticket, then upgrade; A8 holds). */
export async function connect(token: string, tableId: string): Promise<Client> {
	const response = await upgrade(tableId, await getTicket(token, tableId));
	expect(response.status).toBe(101);
	const ws = response.webSocket!;
	ws.accept();
	const messages: ServerMessage[] = [];
	const texts: string[] = [];
	const rawFrames: string[] = [];
	const closed: number[] = [];
	ws.addEventListener("close", (event) => {
		closed.push(event.code);
	});
	ws.addEventListener("message", (event) => {
		const data = event.data as string;
		rawFrames.push(data);
		try {
			messages.push(JSON.parse(data) as ServerMessage);
		} catch {
			texts.push(data);
		}
	});
	return { ws, messages, texts, rawFrames, closed };
}

export async function waitFor(check: () => boolean, ms = 2000): Promise<void> {
	const start = Date.now();
	while (!check()) {
		if (Date.now() - start > ms) throw new Error("timed out waiting for a socket message");
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** POST /chapters for this table (title optional), as the app sends it. */
export function openChapter(
	token: string,
	tableId: string,
	body: { title?: string | null; clientCmdId?: string } = {},
): Promise<Response> {
	return call(
		`/api/tables/${tableId}/chapters`,
		authed(token, json({ clientCmdId: cmdId(), ...body })),
	);
}

/** POST /chapters/:number/close or /reopen (FEED-06), as the app sends it. */
export function changeChapter(
	token: string,
	tableId: string,
	number: number | string,
	command: "close" | "reopen",
): Promise<Response> {
	return call(
		`/api/tables/${tableId}/chapters/${number}/${command}`,
		authed(token, { method: "POST" }),
	);
}

/** PATCH /chapters/:number (Phase 2 D-35): the GM's new title. */
export function renameChapter(
	token: string,
	tableId: string,
	number: number | string,
	body: unknown,
): Promise<Response> {
	return call(
		`/api/tables/${tableId}/chapters/${number}`,
		authed(token, { ...json(body), method: "PATCH" }),
	);
}

/** GET /chapters/:number/events (FEED-06): the end of the chapter, or `query` ("?before=12"). */
export function getChapterPage(
	token: string,
	tableId: string,
	number: number | string,
	query = "",
): Promise<Response> {
	return call(`/api/tables/${tableId}/chapters/${number}/events${query}`, authed(token));
}

/** GET /conversation/events (FEED-03): the messages of the Conversa before a seq. */
export function getConversationPage(
	token: string,
	tableId: string,
	query: string,
): Promise<Response> {
	return call(`/api/tables/${tableId}/conversation/events${query}`, authed(token));
}

/** What an event says, for the tests that look at its text alone ("" for a line of the system). */
export const textOf = (event: Pick<TableEvent, "blocks">): string =>
	textsOf(event.blocks).join("\n");

/** The command of a story message of one block, as the app sends it. */
export const storyMessage = (type: string, text: string) => ({
	channel: "story",
	blocks: [{ type, text }],
	to: [] as string[],
	replyTo: null as number | null,
	clientCmdId: cmdId(),
});

/**
 * POST /messages with a story message for the table, or `to` some. The short form (`type` and
 * `text`) is a message of one block; `blocks` is the list itself.
 */
export function postStory(
	token: string,
	tableId: string,
	{
		type = "",
		text = "",
		...body
	}: {
		type?: string;
		text?: string;
		blocks?: unknown;
		to?: string[];
		replyTo?: unknown;
		clientCmdId?: string;
	},
): Promise<Response> {
	return call(
		`/api/tables/${tableId}/messages`,
		authed(token, json({ ...storyMessage(type, text), ...body })),
	);
}

/** POST /messages with a Conversa message (FEED-03) for the table, or `to` some. */
export function postConversation(
	token: string,
	tableId: string,
	{ text, ...body }: { text: string; to?: string[]; replyTo?: unknown; clientCmdId?: string },
): Promise<Response> {
	return call(
		`/api/tables/${tableId}/messages`,
		authed(token, json({ ...storyMessage("ooc", text), channel: "conversation", ...body })),
	);
}

/** POST /messages/:seq/edits (FEED-05): the author's new `texts`, or `text` for one block. */
export function postEdit(
	token: string,
	tableId: string,
	seq: number | string,
	{
		text = "",
		...body
	}: { text?: string; texts?: unknown; clientCmdId?: string } & Record<string, unknown>,
): Promise<Response> {
	return call(
		`/api/tables/${tableId}/messages/${seq}/edits`,
		authed(token, json({ texts: [text], clientCmdId: cmdId(), ...body })),
	);
}

/** GET /messages/:seq/versions (FEED-05): the message before each of its edits. */
export function getVersions(
	token: string,
	tableId: string,
	seq: number | string,
): Promise<Response> {
	return call(`/api/tables/${tableId}/messages/${seq}/versions`, authed(token));
}

/** POST /read-cursor (FEED-03, Phase 2 D-29): this seat has read the Conversa up to `seq`. */
export function postReadCursor(
	token: string,
	tableId: string,
	seq: unknown,
	extra: Record<string, unknown> = {},
): Promise<Response> {
	return call(
		`/api/tables/${tableId}/read-cursor`,
		authed(token, json({ channel: "conversation", seq, ...extra })),
	);
}

export async function snapshotOf(token: string, tableId: string): Promise<Snapshot> {
	const response = await call(`/api/tables/${tableId}/snapshot`, authed(token));
	expect(response.status).toBe(200);
	return response.json<Snapshot>();
}

/** Every event a snapshot carries (story window plus Conversa window), by seq. */
export function visibleEvents(snapshot: Snapshot): TableEvent[] {
	return [...(snapshot.story?.page.events ?? []), ...snapshot.conversation.events].sort(
		(a, b) => a.seq - b.seq,
	);
}

/** GET /events?after= (FEED-08), as the app asks for what it missed. */
export function getEvents(
	token: string,
	tableId: string,
	after: number | string,
): Promise<Response> {
	return call(`/api/tables/${tableId}/events?after=${after}`, authed(token));
}

/**
 * Walks the catch-up pages from a cursor the way the app does (the next `after` is
 * scannedThrough) and returns every page read. Fails after 20 pages: a loop that never ends.
 */
export async function catchUpAll(
	token: string,
	tableId: string,
	after: number,
): Promise<{ events: TableEvent[]; pages: CatchUpPage[] }> {
	const pages: CatchUpPage[] = [];
	let cursor = after;
	while (pages.length < 20) {
		const response = await getEvents(token, tableId, cursor);
		expect(response.status).toBe(200);
		const page = catchUpPageSchema.parse(await response.json());
		pages.push(page);
		cursor = page.scannedThrough;
		if (cursor >= page.headSeq) return { events: pages.flatMap((p) => p.events), pages };
	}
	throw new Error("the catch-up never ended");
}

export type RawEvent = {
	seatId: string;
	body: string;
	to?: string[];
	chapter?: number | null;
	/** The seq it answers, unchecked: only the command refuses what may not be answered. */
	replyTo?: number;
};

/** Writes messages of one block straight into the log (the command path is in leak.test.ts). */
export function insertEvents(tableId: string, rows: readonly RawEvent[]): Promise<void> {
	return runInDurableObject(env.TABLE_ROOM.getByName(tableId), (_room: TableRoom, state) => {
		for (const { seatId, body, to, chapter = 1, replyTo = null } of rows) {
			state.storage.sql.exec(
				"INSERT INTO events (type, seat_id, blocks, audience, recipients, chapter_number, reply_to_seq, created_at) VALUES ('message', ?, ?, ?, ?, ?, ?, 1)",
				seatId,
				JSON.stringify([{ type: chapter === null ? "ooc" : "narration", text: body }]),
				to ? "whisper" : "table",
				to ? JSON.stringify(to) : null,
				chapter,
				replyTo,
			);
		}
	});
}

export const numbered = (seatId: string, count: number, chapter: number | null = 1): RawEvent[] =>
	Array.from({ length: count }, (_, i) => ({ seatId, body: `#${i + 1}`, chapter }));

/** The seat id of the device in this table (read from its own snapshot). */
export async function seatIdOf(token: string, tableId: string): Promise<string> {
	return (await snapshotOf(token, tableId)).mySeatId;
}

/**
 * A GM (named "Bea") plus the named players already seated through one invite. With
 * `chapter: true` the GM has opened "Sessão 1", so story messages are accepted.
 */
export async function tableWith(
	playerNames: string[],
	options: { chapter?: boolean } = {},
): Promise<{ gm: CreatedDevice; players: CreatedDevice[]; tableId: string }> {
	const { gm, tableId } = await createGmTable();
	const players: CreatedDevice[] = [];
	if (playerNames.length > 0) {
		const { code } = await createInvite(gm.token, tableId);
		for (const name of playerNames) {
			const player = await createDevice(name);
			const joined = await joinWith(player.token, code);
			if (joined.status !== 200) throw new Error(`join failed: ${joined.status}`);
			players.push(player);
		}
	}
	if (options.chapter) {
		const opened = await openChapter(gm.token, tableId);
		if (opened.status !== 201) throw new Error(`openChapter failed: ${opened.status}`);
	}
	return { gm, players, tableId };
}

/** FEED-04: posts a whisper to the seats in `to`, in the story (`type`) or in the Conversa. */
export function postWhisper(
	token: string,
	tableId: string,
	{ channel, type, ...body }: { channel: Channel; type: MessageType; to: string[]; text: string },
): Promise<Response> {
	return channel === "story"
		? postStory(token, tableId, { type, ...body })
		: postConversation(token, tableId, body);
}

/**
 * Phase 2 D-26: one device in the leak test, with every byte the server ever sent it: the raw
 * frames of each socket it opened and the raw body of each answer it read.
 */
export class SeatRecorder {
	readonly bodies: string[] = [];
	/** True once a recovery code took this device's seat (ACCS-05): every read must answer 410. */
	moved = false;
	/** Every socket this device opened. */
	readonly sockets: Client[] = [];

	constructor(
		readonly name: string,
		readonly token: string,
		/** The table this device sits at: another one than the scenario's for an outsider. */
		readonly tableId: string,
	) {}

	/** Every frame received so far, on every socket. */
	get frames(): string[] {
		return this.sockets.flatMap((socket) => socket.rawFrames);
	}

	async openSocket(): Promise<Client> {
		const client = await connect(this.token, this.tableId);
		this.sockets.push(client);
		return client;
	}

	/** Checks the status first and only then keeps the body, so an error never reads as "clean". */
	async record(what: string, answer: Promise<Response>, status: number): Promise<string> {
		const response = await answer;
		expect(response.status, `${what} (${this.name})`).toBe(status);
		const body = await response.text();
		this.bodies.push(body);
		return body;
	}

	close(): void {
		for (const { ws } of this.sockets) ws.close(1000, "done");
	}
}

/** One whisper already sent, edited and answered, and the public message posted after it. */
export type WhisperScenario = {
	tableId: string;
	channel: Channel;
	/** The chapter of a story whisper; null in the Conversa. */
	chapterNumber: number | null;
	/** The whisper's seq. */
	seq: number;
	/** Text only the whisper has, as it was sent. */
	canary: string;
	/** The same of its second block (FEED-10); null when it has one. */
	secondCanary: string | null;
	/** Text only its edit has (T-02-10-01). */
	editCanary: string;
	secondEditCanary: string | null;
	/** The seq of the edit: whatever is read after it has the answer and not the whisper. */
	afterEdit: number;
	/** The answer one of its readers wrote after the edit (FEED-11): its seq, and text only it has. */
	replySeq: number;
	replyCanary: string;
	/** Text of the public message posted after it, in the story and in the Conversa. */
	marker: string;
	/** Names of the seats that may read the whisper: author, recipients and the GM. */
	readers: string[];
};

export type ReadPath = {
	name: string;
	read(token: string, tableId: string, scenario: WhisperScenario): Promise<Response>;
	/** Whether this read should contain the scenario's whisper (by channel, chapter and seq). */
	covers(scenario: WhisperScenario): boolean;
	/** The one status this read must answer to this seat. */
	expectedStatus(seat: SeatRecorder, scenario: WhisperScenario): number;
	/**
	 * True for a read about the whisper alone: its 200 never holds the public marker nor the answer,
	 * so it goes only to a reader and always holds every text of the whisper.
	 */
	whisperOnly?: boolean;
	/**
	 * True for the read that starts after the edit: a reader finds the answer in it, and the whisper
	 * only as the answer's excerpt.
	 */
	excerptOnly?: boolean;
};

/** Every text of the scenario that only its readers may ever get, with what to call it. */
export function secretsOf(scenario: WhisperScenario): [what: string, text: string][] {
	const { canary, secondCanary, editCanary, secondEditCanary, replyCanary } = scenario;
	const all: [string, string | null][] = [
		["whisper", canary],
		["whisper's second block", secondCanary],
		["edit", editCanary],
		["edit's second block", secondEditCanary],
		["answer", replyCanary],
	];
	return all.filter((secret): secret is [string, string] => secret[1] !== null);
}

/** Checks the field of the answer itself: the original beside it would hide that it is missing. */
export function expectEditedExcerpt(
	where: string,
	answer: TableEvent | undefined,
	{ editCanary, secondEditCanary }: WhisperScenario,
): void {
	const excerpt = answer?.reply?.excerpt;
	expect(excerpt, `${where} quotes the edited text`).toContain(editCanary);
	if (secondEditCanary === null) return;
	expect(excerpt, `${where} quotes the edited text`).toContain(secondEditCanary);
}

/** The event `seq` in the body of any read: a page, a catch-up or a snapshot. */
function eventIn(body: string, seq: number): TableEvent | undefined {
	const { events = [], story, conversation } = JSON.parse(body) as Partial<Snapshot & FeedPage>;
	return [...events, ...(story?.page.events ?? []), ...(conversation?.events ?? [])].find(
		(event) => event.seq === seq,
	);
}

/** 200 for a seat of the scenario's table, 404 not_member for a device of another table. */
export const memberStatus = (seat: SeatRecorder, scenario: WhisperScenario): number =>
	seat.tableId === scenario.tableId ? 200 : 404;

/**
 * Phase 2 D-26: every HTTP read that answers with events. A plan that adds a read path adds one
 * entry here, and the whole matrix of leak.test.ts runs over it.
 */
export const READ_PATHS: ReadPath[] = [
	{
		name: "GET /snapshot",
		read: (token, tableId) => call(`/api/tables/${tableId}/snapshot`, authed(token)),
		// Both windows: the end of the open chapter and the end of the Conversa.
		covers: () => true,
		expectedStatus: memberStatus,
	},
	{
		name: "GET /events?after=0",
		// The whole log in one page: the scenarios' tables have far fewer rows than CATCH_UP_PAGE.
		read: (token, tableId) => getEvents(token, tableId, 0),
		covers: () => true,
		expectedStatus: memberStatus,
	},
	{
		name: "GET /events?after=<the edit>",
		read: (token, tableId, { afterEdit }) => getEvents(token, tableId, afterEdit),
		covers: () => true,
		expectedStatus: memberStatus,
		excerptOnly: true,
	},
	// The scenario's chapter from both ends (Sessão 1 for a whisper of the Conversa, which must not
	// show up in it for anybody).
	...["", "?from=start"].map((query): ReadPath => ({
		name: `GET /chapters/:number/events${query}`,
		read: (token, tableId, { chapterNumber }) =>
			getChapterPage(token, tableId, chapterNumber ?? 1, query),
		covers: ({ channel }) => channel === "story",
		expectedStatus: memberStatus,
	})),
	// The pages next to a row: everything before the end of the log, and everything from the
	// whisper on (it is the first row after `seq - 1`, and the marker comes after it).
	...[
		{ name: "before", query: () => `?before=${Number.MAX_SAFE_INTEGER}` },
		{ name: "after", query: ({ seq }: WhisperScenario) => `?after=${seq - 1}` },
	].map(({ name, query }): ReadPath => ({
		name: `GET /chapters/:number/events?${name}=`,
		read: (token, tableId, scenario) =>
			getChapterPage(token, tableId, scenario.chapterNumber ?? 1, query(scenario)),
		covers: ({ channel }) => channel === "story",
		expectedStatus: memberStatus,
	})),
	{
		name: "GET /conversation/events?before=",
		read: (token, tableId) =>
			getConversationPage(token, tableId, `?before=${Number.MAX_SAFE_INTEGER}`),
		covers: ({ channel }) => channel === "conversation",
		expectedStatus: memberStatus,
	},
	{
		name: "GET /messages/:seq/versions",
		read: (token, tableId, { seq }) => getVersions(token, tableId, seq),
		covers: () => true,
		// A member who did not receive the whisper is told what is told about a seq nobody used.
		expectedStatus: (seat, { readers }) => (readers.includes(seat.name) ? 200 : 404),
		whisperOnly: true,
	},
];

/**
 * The rules of one cell of the matrix (path × seat), in one place so no path can skip them:
 * 1. the answer has exactly the expected status, checked before its body is read;
 * 2. every 200 holds the public marker, and, when the seat may read the whisper and the path covers
 *    it, every text of the whisper, as sent and as edited, and its answer, whose own excerpt holds
 *    the edited text (positive control: an empty or broken read fails). Two paths differ:
 *    - a `whisperOnly` read has no marker and never the answer: any 200 of it needs every text of
 *      the whisper;
 *    - an `excerptOnly` read holds the answer with its excerpt, and never the original words;
 * 3. for every other seat the body holds none of those texts, the answer's included;
 * 4. a 404 is exactly the refusal for something that does not exist: not_found to a member,
 *    not_member to a device of another table;
 * 5. a device whose seat moved hears 410 seat_moved on every path, and nothing else.
 */
export async function checkReadPath(
	path: ReadPath,
	seat: SeatRecorder,
	scenario: WhisperScenario,
): Promise<void> {
	const status = seat.moved ? 410 : path.expectedStatus(seat, scenario);
	const answer = path.read(seat.token, scenario.tableId, scenario);
	const body = await seat.record(path.name, answer, status);
	const where = `${path.name} read by ${seat.name}`;
	const mayRead = scenario.readers.includes(seat.name);
	if (status === 200) {
		if (!path.whisperOnly) {
			expect(body.includes(scenario.marker), `${where} holds the public marker`).toBe(true);
		}
		if (path.whisperOnly || (mayRead && path.covers(scenario))) {
			for (const [what, text] of secretsOf(scenario)) {
				const holds =
					text === scenario.replyCanary
						? !path.whisperOnly
						: !path.excerptOnly ||
							text === scenario.editCanary ||
							text === scenario.secondEditCanary;
				expect(body.includes(text), `${where} ${holds ? "holds" : "never holds"} the ${what}`).toBe(
					holds,
				);
			}
			if (!path.whisperOnly) {
				expectEditedExcerpt(where, eventIn(body, scenario.replySeq), scenario);
			}
		}
	}
	if (!mayRead) {
		for (const [what, text] of secretsOf(scenario)) {
			expect(body.includes(text), `${where} leaks the ${what}`).toBe(false);
		}
	}
	if (status === 410) {
		expect(body, `${where} says only that the seat moved`).toBe('{"error":"seat_moved"}');
	}
	if (status === 404) {
		const error = seat.tableId === scenario.tableId ? "not_found" : "not_member";
		expect(body, `${where} is refused like something that is not there`).toBe(
			JSON.stringify({ error }),
		);
	}
}

/** The whole matrix: every read path for every seat. */
export async function checkReadPaths(
	seats: readonly SeatRecorder[],
	scenario: WhisperScenario,
	paths: readonly ReadPath[] = READ_PATHS,
): Promise<void> {
	for (const path of paths) {
		for (const seat of seats) await checkReadPath(path, seat, scenario);
	}
}
