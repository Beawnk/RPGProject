import { describe, expect, it } from "vitest";
import {
	MAX_MESSAGE_CHARS,
	MAX_PLAYERS,
	actionForMessageType,
	isSameMessage,
	messageCounter,
	postMessageSchema,
	postedEventType,
} from "../src/index";

const CMD = "cmd_0123456789abcdef";
const post = (text: string, type = "narration") =>
	postMessageSchema.safeParse({ channel: "story", type, text, to: [], clientCmdId: CMD });

describe("postMessageSchema (D-12)", () => {
	it("accepts exactly 8,000 code points and refuses 8,001", () => {
		expect(post("a".repeat(MAX_MESSAGE_CHARS)).success).toBe(true);
		expect(post("a".repeat(MAX_MESSAGE_CHARS + 1)).success).toBe(false);
	});

	it("refuses empty and whitespace-only text", () => {
		expect(post("").success).toBe(false);
		expect(post("   \n\t  ").success).toBe(false);
	});

	it("counts an emoji once (8,000 emoji fit, though their UTF-16 length is 16,000)", () => {
		expect(post("😀".repeat(MAX_MESSAGE_CHARS)).success).toBe(true);
		expect(post("😀".repeat(MAX_MESSAGE_CHARS + 1)).success).toBe(false);
	});

	it("stores CRLF and lone CR as LF and trims the ends", () => {
		const parsed = post("  linha 1\r\nlinha 2\rlinha 3  ");
		expect(parsed.data?.text).toBe("linha 1\nlinha 2\nlinha 3");
	});

	it("accepts the three types and refuses anything else or extra fields", () => {
		for (const type of ["narration", "action", "speech"])
			expect(post("oi", type).success).toBe(true);
		expect(post("oi", "whisper").success).toBe(false);
		expect(
			postMessageSchema.safeParse({
				channel: "story",
				type: "action",
				text: "oi",
				to: [],
				clientCmdId: CMD,
				seq: 1,
			}).success,
		).toBe(false);
		expect(
			postMessageSchema.safeParse({
				channel: "story",
				type: "action",
				text: "oi",
				to: [],
				clientCmdId: "x",
			}).success,
		).toBe(false);
	});
});

describe("postMessageSchema channel (Phase 2, wire version 2)", () => {
	const body = { type: "action", text: "oi", to: [], clientCmdId: CMD };

	it("needs a known channel", () => {
		expect(postMessageSchema.safeParse({ channel: "story", ...body }).success).toBe(true);
		expect(postMessageSchema.safeParse(body).success).toBe(false);
		expect(postMessageSchema.safeParse({ channel: "outro", ...body }).success).toBe(false);
	});

	it("takes a Conversa message as text only, with the same text rules (FEED-03)", () => {
		const conversation = (fields: object) =>
			postMessageSchema.safeParse({
				channel: "conversation",
				text: "oi",
				to: [],
				clientCmdId: CMD,
				...fields,
			}).success;
		expect(conversation({})).toBe(true);
		expect(conversation({ text: "  \n " })).toBe(false);
		expect(conversation({ text: "a".repeat(MAX_MESSAGE_CHARS + 1) })).toBe(false);
		expect(conversation({ type: "action" })).toBe(false);
		expect(conversation({ chapterNumber: 1 })).toBe(false);
	});

	it("stores a Conversa message as ooc and a story message as its own type", () => {
		expect(postedEventType({ channel: "conversation", text: "oi", to: [], clientCmdId: CMD })).toBe(
			"ooc",
		);
		expect(
			postedEventType({ channel: "story", type: "speech", text: "oi", to: [], clientCmdId: CMD }),
		).toBe("speech");
	});
});

describe("postMessageSchema recipients (FEED-04, T-02-04-02)", () => {
	const uuid = (n: number) => `6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8${n}`;
	const story = { channel: "story", type: "action", text: "oi", clientCmdId: CMD };
	const conversation = { channel: "conversation", text: "oi", clientCmdId: CMD };

	it.each([story, conversation])("needs the field `to` in $channel, even for the table", (body) => {
		expect(postMessageSchema.safeParse(body).success).toBe(false);
		expect(postMessageSchema.safeParse({ ...body, to: null }).success).toBe(false);
		expect(postMessageSchema.safeParse({ ...body, to: [] }).success).toBe(true);
	});

	it("takes up to MAX_PLAYERS seat ids and nothing that is not an id", () => {
		const ids = Array.from({ length: MAX_PLAYERS + 1 }, (_, i) => uuid(i));
		expect(postMessageSchema.safeParse({ ...story, to: ids.slice(0, MAX_PLAYERS) }).success).toBe(
			true,
		);
		expect(postMessageSchema.safeParse({ ...story, to: ids }).success).toBe(false);
		expect(postMessageSchema.safeParse({ ...story, to: ["gm"] }).success).toBe(false);
	});

	it("reads ids in canonical lower case, so one seat cannot be spelled two ways (CR-01)", () => {
		const parsed = postMessageSchema.safeParse({ ...story, to: [uuid(1).toUpperCase()] });
		expect(parsed.data?.to).toEqual([uuid(1)]);
	});
});

describe("actionForMessageType (D-09)", () => {
	it("maps each message type to its seat permission", () => {
		expect(actionForMessageType("narration")).toBe("post:narration");
		expect(actionForMessageType("action")).toBe("post:action");
		expect(actionForMessageType("speech")).toBe("post:speech");
		expect(actionForMessageType("ooc")).toBe("post:ooc");
	});
});

describe("messageCounter (D-12)", () => {
	it("is hidden below 6,400 and visible from 6,400", () => {
		expect(messageCounter("a".repeat(6399)).visible).toBe(false);
		const at = messageCounter("a".repeat(6400));
		expect(at.visible).toBe(true);
		expect(at.live).toBe(false);
	});

	it("is announced live from 7,600", () => {
		expect(messageCounter("a".repeat(7599)).live).toBe(false);
		expect(messageCounter("a".repeat(7600)).live).toBe(true);
	});

	it("is over with the excess above 8,000 and not sendable", () => {
		const atLimit = messageCounter("a".repeat(8000));
		expect(atLimit).toMatchObject({ over: false, excess: 0, sendable: true });
		const over = messageCounter("a".repeat(8001));
		expect(over).toMatchObject({ count: 8001, over: true, excess: 1, sendable: false });
	});

	it("is not sendable for empty or whitespace text", () => {
		expect(messageCounter("").sendable).toBe(false);
		expect(messageCounter(" \r\n ").sendable).toBe(false);
		expect(messageCounter(" \r\n ").count).toBe(0);
	});

	it("is not sendable for a text nobody could see, which the schema refuses too (IN-01)", () => {
		expect(messageCounter("\u200b").sendable).toBe(false);
		expect(post("\u200b").success).toBe(false);
	});
});

describe("isSameMessage (IN-03)", () => {
	const [ana, bia] = [
		"00000000-0000-4000-8000-00000000000a",
		"00000000-0000-4000-8000-00000000000b",
	];
	const input = (overrides = {}) => ({
		channel: "story" as const,
		type: "speech" as const,
		text: "Oi",
		to: [bia, ana],
		clientCmdId: CMD,
		...overrides,
	});
	const stored = {
		type: "speech" as const,
		body: "Oi",
		audience: { kind: "whisper" as const, to: [ana, bia] },
	};

	it("is the same with the same type, text and people, in any order", () => {
		expect(isSameMessage(stored, input())).toBe(true);
		const toTable = { ...stored, audience: { kind: "table" as const } };
		expect(isSameMessage(toTable, input({ to: [] }))).toBe(true);
	});

	it.each([
		["type", { type: "action" }],
		["text", { text: "Olá" }],
		["people", { to: [ana] }],
		["people, one of them twice", { to: [ana, ana] }],
		["destination, now the whole table", { to: [] }],
	])("is another one with another %s", (_what, change) => {
		expect(isSameMessage(stored, input(change))).toBe(false);
	});
});
