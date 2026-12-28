import { describe, expect, it } from "vitest";
import {
	applyEdits,
	dropOldEdits,
	EDITABLE_TYPES,
	editMessageSchema,
	editRefusal,
	eventTypeSchema,
	httpStatusFor,
	isSameEdit,
	isSameMessage,
	MAX_BLOCKS,
	MAX_MESSAGE_CHARS,
	MAX_VERSIONS,
	textsOf,
	versionsSchema,
	type Block,
	type TableEvent,
	type TextBlockType,
} from "../src/index";

/** A list of blocks from [type, text] pairs. */
const blocksOf = (...pairs: [TextBlockType, string][]): Block[] =>
	pairs.map(([type, text]) => ({ type, text }));

const message = (seq: number, overrides: Partial<TableEvent> = {}): TableEvent => ({
	seq,
	type: "message",
	seatId: "ana",
	blocks: blocksOf(["action", `e${seq}`]),
	createdAt: 1000 + seq,
	chapterNumber: 1,
	audience: { kind: "table" },
	targetSeq: null,
	reply: null,
	...overrides,
});
const edit = (seq: number, targetSeq: number, ...texts: string[]): TableEvent =>
	message(seq, {
		type: "message.edited",
		targetSeq,
		blocks: texts.map((text) => ({ type: "action", text })),
	});

const clientCmdId = "cmd_0123456789abcdef";

describe("editMessageSchema (FEED-05, D-12)", () => {
	it("takes the texts, normalized like a message, and the command id", () => {
		expect(editMessageSchema.parse({ texts: ["  oi\r\nvocê ", "tchau"], clientCmdId })).toEqual({
			texts: ["oi\nvocê", "tchau"],
			clientCmdId,
		});
	});

	it("refuses any other field: destination, type and chapter come from the original", () => {
		for (const extra of [
			{ to: [] },
			{ type: "speech" },
			{ text: "oi" },
			{ blocks: [{ type: "speech", text: "oi" }] },
			{ channel: "story" },
			{ chapterNumber: 2 },
			{ audience: { kind: "table" } },
		]) {
			expect(editMessageSchema.safeParse({ texts: ["oi"], clientCmdId, ...extra }).success).toBe(
				false,
			);
		}
	});

	it("has the limits of a message: 1 to 8,000 characters, with something to see (IN-01)", () => {
		const accepts = (...texts: string[]) =>
			editMessageSchema.safeParse({ texts, clientCmdId }).success;
		expect(accepts("a".repeat(MAX_MESSAGE_CHARS))).toBe(true);
		expect(accepts("a".repeat(MAX_MESSAGE_CHARS + 1))).toBe(false);
		expect(accepts("")).toBe(false);
		expect(accepts(" \n ")).toBe(false);
		expect(accepts("\u200B\u2800")).toBe(false);
	});

	it("the limit is on the sum, and there are 1 to MAX_BLOCKS texts (Phase 2.1 D-03)", () => {
		const accepts = (texts: string[]) =>
			editMessageSchema.safeParse({ texts, clientCmdId }).success;
		const half = "a".repeat(MAX_MESSAGE_CHARS / 2);
		expect(accepts([half, half])).toBe(true);
		expect(accepts([half, `${half}a`])).toBe(false);
		expect(accepts(["oi", " "])).toBe(false);
		expect(accepts([])).toBe(false);
		expect(accepts(Array.from({ length: MAX_BLOCKS }, () => "a"))).toBe(true);
		expect(accepts(Array.from({ length: MAX_BLOCKS + 1 }, () => "a"))).toBe(false);
	});
});

describe("editRefusal (FEED-05, D-09, D-11)", () => {
	const open = { number: 2, closedAt: null };
	const closed = { number: 1, closedAt: 10 };
	const refusal = (original: Partial<TableEvent>, seatId = "ana") =>
		editRefusal({ original: message(5, original), seatId, chapters: [closed, open] });

	it("lets the author edit the four kinds of text while the session is open", () => {
		for (const type of ["narration", "action", "speech"] as const) {
			expect(refusal({ blocks: blocksOf([type, "oi"]), chapterNumber: 2 })).toBeNull();
		}
		expect(refusal({ blocks: blocksOf(["ooc", "oi"]), chapterNumber: null })).toBeNull();
	});

	it("refuses everybody else", () => {
		expect(refusal({ chapterNumber: 2 }, "gm")).toBe("not_author");
		expect(refusal({ chapterNumber: null }, "gm")).toBe("not_author");
	});

	it("refuses a message of a closed session, or of one that is not there", () => {
		expect(refusal({ chapterNumber: 1 })).toBe("chapter_closed");
		expect(refusal({ chapterNumber: 9 })).toBe("chapter_closed");
	});

	it("refuses every other type, whoever asks: a closed list (FEED-05)", () => {
		for (const type of eventTypeSchema.options) {
			if (EDITABLE_TYPES.includes(type)) continue;
			expect(refusal({ type, chapterNumber: null }), type).toBe("invalid_input");
		}
		expect(EDITABLE_TYPES).toEqual(["message"]);
	});

	it("refuses a message with no text block: there is nothing to edit (Phase 2.1 D-06)", () => {
		expect(refusal({ blocks: [], chapterNumber: 2 })).toBe("invalid_input");
	});

	it("each refusal has its HTTP status", () => {
		expect(httpStatusFor("not_author")).toBe(403);
		expect(httpStatusFor("chapter_closed")).toBe(409);
	});
});

describe("isSameEdit (IN-03 for edits)", () => {
	it("is a retry only with the same message and the same texts", () => {
		const stored = edit(9, 5, "novo");
		expect(isSameEdit(stored, { targetSeq: 5, texts: ["novo"] })).toBe(true);
		expect(isSameEdit(stored, { targetSeq: 6, texts: ["novo"] })).toBe(false);
		expect(isSameEdit(stored, { targetSeq: 5, texts: ["outro"] })).toBe(false);
		const two = edit(9, 5, "um", "dois");
		expect(isSameEdit(two, { targetSeq: 5, texts: ["um", "dois"] })).toBe(true);
		expect(isSameEdit(two, { targetSeq: 5, texts: ["dois", "um"] })).toBe(false);
		expect(isSameEdit(two, { targetSeq: 5, texts: ["um"] })).toBe(false);
		expect(isSameEdit(two, { targetSeq: 5, texts: ["um", "dois", "três"] })).toBe(false);
	});

	it("a message is never taken for an edit, nor an edit for a message", () => {
		const said = { ...message(5, { blocks: blocksOf(["ooc", "x"]) }), replyTo: null };
		expect(isSameEdit(said, { targetSeq: 5, texts: ["x"] })).toBe(false);
		const input = {
			channel: "conversation" as const,
			blocks: [{ type: "ooc" as const, text: "x" }],
			to: [],
			replyTo: null,
			clientCmdId,
		};
		expect(isSameMessage(said, input)).toBe(true);
		expect(isSameMessage({ ...said, type: "message.edited" }, input)).toBe(false);
	});
});

describe("applyEdits (FEED-05)", () => {
	it("keeps what the message answers, which an edit never carries (FEED-11)", () => {
		const reply = { seq: 1, seatId: "bia", excerpt: "Oi.", textSeq: 1 };
		const [answer] = applyEdits([message(2, { reply }), edit(3, 2, "novo")]);
		expect(answer).toMatchObject({ reply, latestEditSeq: 3 });
	});

	it("gives each message its newest text and when it changed, and leaves the edits out", () => {
		const events = [message(1), message(2), edit(3, 1, "um"), edit(4, 1, "dois")];
		expect(applyEdits(events)).toEqual([
			{ ...message(1), blocks: blocksOf(["action", "dois"]), editedAt: 1004, latestEditSeq: 4 },
			{ ...message(2), editedAt: null, latestEditSeq: null },
		]);
	});

	it("the highest seq wins whatever the order", () => {
		const [current] = applyEdits([edit(4, 1, "dois"), message(1), edit(3, 1, "um")]);
		expect(textsOf(current!.blocks)).toEqual(["dois"]);
	});

	it("changes only the text: block types, author, audience, time and chapter are the original's", () => {
		const whisper = message(1, {
			blocks: blocksOf(["speech", "oi"]),
			audience: { kind: "whisper", to: ["bia"] },
		});
		// An edit that says something else about the message is not believed.
		const odd = { ...edit(3, 1, "novo"), seatId: "gm", chapterNumber: 7 };
		expect(applyEdits([whisper, odd])).toEqual([
			{ ...whisper, blocks: blocksOf(["speech", "novo"]), editedAt: 1003, latestEditSeq: 3 },
		]);
	});

	it("puts each text in its own block, in order (Phase 2.1 D-05)", () => {
		const three = message(1, {
			blocks: blocksOf(["action", "a"], ["speech", "b"], ["action", "c"]),
		});
		const [current] = applyEdits([three, edit(3, 1, "a", "B", "c")]);
		expect(current?.blocks).toEqual(blocksOf(["action", "a"], ["speech", "B"], ["action", "c"]));
	});

	it("an edit with another number of texts loses nothing of the original", () => {
		const two = message(1, { blocks: blocksOf(["action", "a"], ["speech", "b"]) });
		expect(applyEdits([two, edit(3, 1, "só um")])).toEqual([
			{ ...two, editedAt: null, latestEditSeq: null },
		]);
	});

	it("an edit whose message is not there draws nothing", () => {
		expect(applyEdits([edit(3, 1, "solto")])).toEqual([]);
	});

	it("does not change its input", () => {
		const events = [Object.freeze(message(1)), Object.freeze(edit(3, 1, "novo"))];
		applyEdits(Object.freeze(events));
		expect(textsOf(events[0]!.blocks)).toEqual(["e1"]);
	});
});

describe("dropOldEdits", () => {
	it("keeps the messages and the newest edit of each, in order", () => {
		const events = [message(1), message(2), edit(3, 1, "a"), edit(4, 2, "b"), edit(5, 1, "c")];
		expect(dropOldEdits(events).map((event) => event.seq)).toEqual([1, 2, 4, 5]);
	});
});

describe("versionsSchema (FEED-05, D-10)", () => {
	const versions = (count: number) =>
		Array.from({ length: count }, (_, i) => ({
			seq: i + 1,
			blocks: blocksOf(["action", `v${i}`], ["speech", "oi"]),
			createdAt: i,
		}));

	it("takes from one version to MAX_VERSIONS, and never none: the original is always there", () => {
		expect(versionsSchema.safeParse({ versions: versions(1) }).success).toBe(true);
		expect(versionsSchema.safeParse({ versions: versions(MAX_VERSIONS) }).success).toBe(true);
		expect(versionsSchema.safeParse({ versions: versions(MAX_VERSIONS + 1) }).success).toBe(false);
		expect(versionsSchema.safeParse({ versions: [] }).success).toBe(false);
	});
});
