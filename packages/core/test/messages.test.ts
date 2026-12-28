import { describe, expect, it } from "vitest";
import {
	MAX_BLOCKS,
	MAX_MESSAGE_CHARS,
	MAX_PLAYERS,
	actionForBlock,
	channelOf,
	isSameMessage,
	messageCounter,
	postMessageSchema,
} from "../src/index";

const CMD = "cmd_0123456789abcdef";
const postBlocks = (...pairs: [type: string, text: string][]) =>
	postMessageSchema.safeParse({
		channel: "story",
		blocks: pairs.map(([type, text]) => ({ type, text })),
		to: [],
		replyTo: null,
		clientCmdId: CMD,
	});
const post = (text: string, type = "narration") => postBlocks([type, text]);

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
		expect(parsed.data?.blocks).toEqual([{ type: "narration", text: "linha 1\nlinha 2\nlinha 3" }]);
	});

	it("accepts the three types and refuses anything else or extra fields", () => {
		for (const type of ["narration", "action", "speech"])
			expect(post("oi", type).success).toBe(true);
		expect(post("oi", "whisper").success).toBe(false);
		expect(post("oi", "ooc").success).toBe(false);
		const input = {
			channel: "story",
			blocks: [{ type: "action", text: "oi" }],
			to: [],
			replyTo: null,
		};
		const accepts = (fields: object) =>
			postMessageSchema.safeParse({ ...input, clientCmdId: CMD, ...fields }).success;
		expect(accepts({})).toBe(true);
		expect(accepts({ seq: 1 })).toBe(false);
		expect(accepts({ type: "action", text: "oi" })).toBe(false);
		expect(accepts({ clientCmdId: "x" })).toBe(false);
		expect(accepts({ blocks: [{ type: "action", text: "oi", seatId: "gm" }] })).toBe(false);
	});
});

describe("postMessageSchema blocks (FEED-10)", () => {
	const half = "a".repeat(MAX_MESSAGE_CHARS / 2);

	it("takes actions and speeches together, in any number and order, and keeps that order", () => {
		const parsed = postBlocks(["speech", "Oi."], ["action", " Aceno. "], ["action", "Entro."]);
		expect(parsed.data?.blocks).toEqual([
			{ type: "speech", text: "Oi." },
			{ type: "action", text: "Aceno." },
			{ type: "action", text: "Entro." },
		]);
	});

	it("the limit is on the sum: 8,000 in two blocks pass and 8,001 do not (D-03)", () => {
		expect(postBlocks(["action", half], ["speech", half]).success).toBe(true);
		expect(postBlocks(["action", half], ["speech", `${half}a`]).success).toBe(false);
	});

	it("refuses an empty block, wherever it is", () => {
		expect(postBlocks(["action", "Entro."], ["speech", ""]).success).toBe(false);
		expect(postBlocks(["action", " \n "], ["speech", "Oi."]).success).toBe(false);
	});

	it("takes 1 to MAX_BLOCKS blocks", () => {
		const many = (count: number) =>
			postBlocks(...Array.from({ length: count }, (): [string, string] => ["action", "a"]));
		expect(many(0).success).toBe(false);
		expect(many(MAX_BLOCKS).success).toBe(true);
		expect(many(MAX_BLOCKS + 1).success).toBe(false);
	});

	it("a narration is alone", () => {
		expect(postBlocks(["narration", "Chove."], ["action", "Corro."]).success).toBe(false);
		expect(postBlocks(["speech", "Oi."], ["narration", "Chove."]).success).toBe(false);
		expect(postBlocks(["narration", "Chove."], ["narration", "Venta."]).success).toBe(false);
	});

	it("refuses a list that is not one, without throwing", () => {
		for (const blocks of [
			undefined,
			null,
			"oi",
			{},
			[null],
			["oi"],
			[{ type: "action", text: 5 }],
		]) {
			const input = { channel: "story", blocks, to: [], replyTo: null, clientCmdId: CMD };
			expect(postMessageSchema.safeParse(input).success).toBe(false);
		}
	});
});

describe("postMessageSchema channel (Phase 2)", () => {
	const body = {
		blocks: [{ type: "action", text: "oi" }],
		to: [],
		replyTo: null,
		clientCmdId: CMD,
	};

	it("needs a known channel", () => {
		expect(postMessageSchema.safeParse({ channel: "story", ...body }).success).toBe(true);
		expect(postMessageSchema.safeParse(body).success).toBe(false);
		expect(postMessageSchema.safeParse({ channel: "outro", ...body }).success).toBe(false);
	});

	it("takes a Conversa message as one ooc block, with the same text rules (FEED-03)", () => {
		const conversation = (fields: object) =>
			postMessageSchema.safeParse({
				channel: "conversation",
				blocks: [{ type: "ooc", text: "oi" }],
				to: [],
				replyTo: null,
				clientCmdId: CMD,
				...fields,
			}).success;
		expect(conversation({})).toBe(true);
		const ooc = (text: string) => ({ type: "ooc", text });
		expect(conversation({ blocks: [ooc("  \n ")] })).toBe(false);
		expect(conversation({ blocks: [ooc("a".repeat(MAX_MESSAGE_CHARS + 1))] })).toBe(false);
		expect(conversation({ blocks: [ooc("oi"), ooc("oi")] })).toBe(false);
		expect(conversation({ blocks: [] })).toBe(false);
		expect(conversation({ blocks: [{ type: "action", text: "oi" }] })).toBe(false);
		expect(conversation({ type: "action" })).toBe(false);
		expect(conversation({ chapterNumber: 1 })).toBe(false);
	});

	it("an event with no chapter is of the Conversa, any other is of the story", () => {
		expect(channelOf({ chapterNumber: null })).toBe("conversation");
		expect(channelOf({ chapterNumber: 1 })).toBe("story");
	});
});

describe("postMessageSchema recipients (FEED-04, T-02-04-02)", () => {
	const uuid = (n: number) => `6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8${n}`;
	const story = {
		channel: "story",
		blocks: [{ type: "action", text: "oi" }],
		replyTo: null,
		clientCmdId: CMD,
	};
	const conversation = {
		channel: "conversation",
		blocks: [{ type: "ooc", text: "oi" }],
		replyTo: null,
		clientCmdId: CMD,
	};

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

describe("postMessageSchema replyTo (FEED-11)", () => {
	const body = { to: [], clientCmdId: CMD };
	const story = { channel: "story", blocks: [{ type: "action", text: "oi" }], ...body };
	const conversation = { channel: "conversation", blocks: [{ type: "ooc", text: "oi" }], ...body };

	it.each([story, conversation])("is required in $channel: a seq, or null", (input) => {
		const accepts = (fields: object) =>
			postMessageSchema.safeParse({ ...input, ...fields }).success;
		expect(accepts({ replyTo: null })).toBe(true);
		expect(accepts({ replyTo: 12 })).toBe(true);
		expect(accepts({})).toBe(false);
		for (const replyTo of [undefined, 0, -1, 1.5, "12", [12], 2 ** 53]) {
			expect(accepts({ replyTo }), String(replyTo)).toBe(false);
		}
	});
});

describe("actionForBlock (D-09)", () => {
	it("maps each block type to its seat permission", () => {
		expect(actionForBlock("narration")).toBe("post:narration");
		expect(actionForBlock("action")).toBe("post:action");
		expect(actionForBlock("speech")).toBe("post:speech");
		expect(actionForBlock("ooc")).toBe("post:ooc");
	});
});

describe("messageCounter (D-12)", () => {
	it("is hidden below 6,400 and visible from 6,400", () => {
		expect(messageCounter(["a".repeat(6399)]).visible).toBe(false);
		const at = messageCounter(["a".repeat(6400)]);
		expect(at.visible).toBe(true);
		expect(at.live).toBe(false);
	});

	it("is announced live from 7,600", () => {
		expect(messageCounter(["a".repeat(7599)]).live).toBe(false);
		expect(messageCounter(["a".repeat(7600)]).live).toBe(true);
	});

	it("is over with the excess above 8,000 and not sendable", () => {
		const atLimit = messageCounter(["a".repeat(8000)]);
		expect(atLimit).toMatchObject({ over: false, excess: 0, sendable: true });
		const over = messageCounter(["a".repeat(8001)]);
		expect(over).toMatchObject({ count: 8001, over: true, excess: 1, sendable: false });
	});

	it("sums the texts of the blocks, each trimmed by itself (Phase 2.1 D-03)", () => {
		expect(messageCounter(["a".repeat(8000), " b "])).toMatchObject({ count: 8001, excess: 1 });
		expect(messageCounter([" oi ", " tchau "]).count).toBe(7);
		expect(messageCounter([]).sendable).toBe(false);
	});

	it("is not sendable for empty or whitespace text", () => {
		expect(messageCounter([""]).sendable).toBe(false);
		expect(messageCounter([" \r\n "]).sendable).toBe(false);
		expect(messageCounter([" \r\n "]).count).toBe(0);
	});

	it("is not sendable for a text nobody could see, which the schema refuses too (IN-01)", () => {
		expect(messageCounter(["\u200b"]).sendable).toBe(false);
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
		blocks: [
			{ type: "action" as const, text: "Aceno." },
			{ type: "speech" as const, text: "Oi" },
		],
		to: [bia, ana],
		replyTo: null,
		clientCmdId: CMD,
		...overrides,
	});
	const stored = {
		type: "message" as const,
		blocks: input().blocks,
		audience: { kind: "whisper" as const, to: [ana, bia] },
		replyTo: null as number | null,
	};

	const aceno = { type: "action" as const, text: "Aceno." };

	it("is the same with the same blocks in order, and the same people in any order", () => {
		expect(isSameMessage(stored, input())).toBe(true);
		const toTable = { ...stored, audience: { kind: "table" as const } };
		expect(isSameMessage(toTable, input({ to: [] }))).toBe(true);
	});

	it("compares the message it answers too (FEED-11)", () => {
		const answer = { ...stored, replyTo: 7 };
		expect(isSameMessage(answer, input({ replyTo: 7 }))).toBe(true);
		expect(isSameMessage(answer, input({ replyTo: 8 }))).toBe(false);
		expect(isSameMessage(answer, input())).toBe(false);
	});

	it.each([
		["type", { blocks: [aceno, { type: "action" as const, text: "Oi" }] }],
		["text", { blocks: [aceno, { type: "speech" as const, text: "Olá" }] }],
		["order", { blocks: [{ type: "speech" as const, text: "Oi" }, aceno] }],
		["number of blocks", { blocks: [aceno] }],
		["people", { to: [ana] }],
		["people, one of them twice", { to: [ana, ana] }],
		["destination, now the whole table", { to: [] }],
		["message answered", { replyTo: 7 }],
	])("is another one with another %s", (_what, change) => {
		expect(isSameMessage(stored, input(change))).toBe(false);
	});
});
