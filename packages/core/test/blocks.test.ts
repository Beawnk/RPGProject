import { describe, expect, it } from "vitest";
import {
	blockSchema,
	excerptOf,
	isTextBlock,
	MAX_BLOCKS,
	MAX_MESSAGE_CHARS,
	MAX_QUOTE_CHARS,
	messageChars,
	messageTextSchema,
	replaceTexts,
	sameBlocks,
	tableEventSchema,
	textsOf,
	type Block,
} from "../src/index";

const aceno: Block = { type: "action", text: "Aceno." };
const oi: Block = { type: "speech", text: "Oi." };
const entro: Block = { type: "action", text: "Entro." };

describe("blockSchema (FEED-10, Phase 2.1 D-06)", () => {
	it("takes the four kinds of text", () => {
		for (const type of ["narration", "action", "speech", "ooc"]) {
			const parsed = blockSchema.safeParse({ type, text: "oi" });
			expect(parsed.success, type).toBe(true);
			expect(parsed.data && isTextBlock(parsed.data)).toBe(true);
		}
	});

	it("refuses an unknown type and a block with no text", () => {
		expect(blockSchema.safeParse({ type: "roll", text: "oi" }).success).toBe(false);
		expect(blockSchema.safeParse({ type: "message", text: "oi" }).success).toBe(false);
		expect(blockSchema.safeParse({ text: "oi" }).success).toBe(false);
		expect(blockSchema.safeParse({ type: "action" }).success).toBe(false);
	});
});

describe("the blocks of an event (Phase 2.1 D-01)", () => {
	const event = (blocks: unknown) => ({
		seq: 1,
		type: "message",
		seatId: "ana",
		blocks,
		createdAt: 1,
		chapterNumber: 1,
		audience: { kind: "table" },
		targetSeq: null,
		reply: null,
	});
	const accepts = (blocks: unknown) => tableEventSchema.safeParse(event(blocks)).success;

	it("are always there, [] for a line of the system, and MAX_BLOCKS at most", () => {
		expect(accepts([aceno, oi])).toBe(true);
		expect(accepts([])).toBe(true);
		expect(accepts(undefined)).toBe(false);
		expect(accepts(null)).toBe(false);
		expect(accepts(Array.from({ length: MAX_BLOCKS }, () => oi))).toBe(true);
		expect(accepts(Array.from({ length: MAX_BLOCKS + 1 }, () => oi))).toBe(false);
	});
});

describe("messageTextSchema (D-12)", () => {
	it("normalizes and needs 1 to 8,000 characters, with something to see", () => {
		expect(messageTextSchema.parse("  a\r\nb ")).toBe("a\nb");
		expect(messageTextSchema.safeParse(" \n ").success).toBe(false);
		expect(messageTextSchema.safeParse("a".repeat(MAX_MESSAGE_CHARS)).success).toBe(true);
		expect(messageTextSchema.safeParse("a".repeat(MAX_MESSAGE_CHARS + 1)).success).toBe(false);
	});
});

describe("replaceTexts (Phase 2.1 D-05)", () => {
	it("changes the texts and keeps the order and the types", () => {
		expect(replaceTexts([aceno, oi, entro], ["Aceno.", "Olá.", "Saio."])).toEqual({
			ok: true,
			value: [aceno, { type: "speech", text: "Olá." }, { type: "action", text: "Saio." }],
		});
	});

	it("refuses one text more and one fewer", () => {
		const refused = { ok: false, error: "invalid_input" };
		expect(replaceTexts([aceno, oi], ["a"])).toEqual(refused);
		expect(replaceTexts([aceno, oi], ["a", "b", "c"])).toEqual(refused);
		expect(replaceTexts([], ["a"])).toEqual(refused);
	});

	it("does not change its input", () => {
		const blocks = Object.freeze([Object.freeze({ ...aceno })]);
		const texts = Object.freeze(["Saio."]);
		replaceTexts(blocks, texts);
		expect(blocks).toEqual([aceno]);
		expect(texts).toEqual(["Saio."]);
	});

	it("giving back the same texts gives back the same blocks", () => {
		const blocks = [oi, aceno, entro];
		expect(replaceTexts(blocks, textsOf(blocks))).toEqual({ ok: true, value: blocks });
	});
});

describe("sameBlocks", () => {
	it("sees the order, the type and the text", () => {
		expect(sameBlocks([aceno, oi], [{ ...aceno }, { ...oi }])).toBe(true);
		expect(sameBlocks([aceno, oi], [oi, aceno])).toBe(false);
		expect(sameBlocks([aceno], [{ ...aceno, type: "speech" }])).toBe(false);
		expect(sameBlocks([aceno], [{ ...aceno, text: "Aceno" }])).toBe(false);
		expect(sameBlocks([aceno], [aceno, oi])).toBe(false);
		expect(sameBlocks([aceno, oi], [aceno])).toBe(false);
	});
});

describe("messageChars (Phase 2.1 D-03)", () => {
	it("counts an emoji as 1, and nothing between the blocks", () => {
		expect(messageChars(["😀", "😀😀"])).toBe(3);
		expect(messageChars([])).toBe(0);
	});

	it("counts each text as the server stores it: trimmed by itself", () => {
		expect(messageChars([" oi ", "\r\ntchau\n"])).toBe(7);
	});
});

describe("excerptOf (FEED-11)", () => {
	const action = (text: string): Block => ({ type: "action", text });

	it("puts the blocks in one line, the speeches between quotes", () => {
		const blocks: Block[] = [
			action("Encosto a mão na porta."),
			{ type: "speech", text: "Tem alguém aí?" },
		];
		expect(excerptOf(blocks)).toBe("Encosto a mão na porta. “Tem alguém aí?”");
		expect(excerptOf([{ type: "ooc", text: "Oi." }])).toBe("Oi.");
		expect(excerptOf([])).toBe("");
	});

	it("turns line breaks, tabs and runs of spaces into one space", () => {
		expect(excerptOf([action("Aceno.\n\n\tEntro   devagar.")])).toBe("Aceno. Entro devagar.");
	});

	it("has MAX_QUOTE_CHARS characters at most, the … included", () => {
		const whole = "a".repeat(MAX_QUOTE_CHARS);
		expect(excerptOf([action(whole)])).toBe(whole);
		expect(excerptOf([action(`${whole}a`)])).toBe(`${"a".repeat(MAX_QUOTE_CHARS - 1)}…`);
	});

	it("never cuts an emoji in half", () => {
		const excerpt = excerptOf([action("😀".repeat(MAX_QUOTE_CHARS + 1))]);
		expect(excerpt).toBe(`${"😀".repeat(MAX_QUOTE_CHARS - 1)}…`);
	});
});
