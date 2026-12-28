import { z } from "./zod";
import { MAX_BLOCKS, MAX_MESSAGE_CHARS, MAX_QUOTE_CHARS } from "./limits";
import { fail, ok, type Result } from "./result";
import { countChars, normalizeText } from "./text";

/**
 * D-12: a text after normalizeText (CRLF → LF, trimmed), between 1 and MAX_MESSAGE_CHARS code
 * points. The composer counter uses the same countChars (Pitfall 10).
 */
export const messageTextSchema = z
	.string()
	.transform(normalizeText)
	.refine((text) => {
		const length = countChars(text);
		return length >= 1 && length <= MAX_MESSAGE_CHARS;
	});

/** A block that is text: the three kinds of the story, and `ooc`, the one of the Conversa. */
export const textBlockSchema = z.object({
	type: z.enum(["narration", "action", "speech", "ooc"]),
	text: z.string(),
});

/**
 * FEED-10, Phase 2.1 D-06: one piece of a message, told apart by `type`. Phase 3 adds the roll as
 * another member, which is not text: whatever depends on being text asks isTextBlock.
 */
export const blockSchema = z.discriminatedUnion("type", [textBlockSchema]);

/** Phase 2.1 D-01: the blocks of one event, in the order they were written. */
export const blocksSchema = blockSchema.array().max(MAX_BLOCKS);

export type TextBlock = z.infer<typeof textBlockSchema>;
export type TextBlockType = TextBlock["type"];
export type Block = z.infer<typeof blockSchema>;

const TEXT_BLOCK_TYPES: ReadonlySet<string> = new Set(textBlockSchema.shape.type.options);

export const isTextBlock = (block: Block): block is TextBlock => TEXT_BLOCK_TYPES.has(block.type);

/** The texts of the text blocks, in order: what an edit replaces. */
export function textsOf(blocks: readonly Block[]): string[] {
	return blocks.filter(isTextBlock).map((block) => block.text);
}

/**
 * Phase 2.1 D-05: the same blocks with new texts in the text ones, in order. Types, order and
 * count stay as they were sent, so a list with one text more or fewer is refused.
 */
export function replaceTexts(blocks: readonly Block[], texts: readonly string[]): Result<Block[]> {
	if (texts.length !== blocks.filter(isTextBlock).length) return fail("invalid_input");
	const left = [...texts];
	return ok(
		blocks.map((block) => (isTextBlock(block) ? { ...block, text: left.shift()! } : block)),
	);
}

/** Whether two lists say the same thing: same blocks, in the same order. */
export function sameBlocks(a: readonly Block[], b: readonly Block[]): boolean {
	return (
		a.length === b.length &&
		a.every((block, i) => block.type === b[i]!.type && block.text === b[i]!.text)
	);
}

/**
 * Phase 2.1 D-03: the characters of a message, the sum of its texts. Each one is counted by
 * itself: in a joined text the separators would count too, and only its ends would be trimmed.
 */
export function messageChars(texts: readonly string[]): number {
	return texts.reduce((sum, text) => sum + countChars(text), 0);
}

/**
 * FEED-11: a message in one line, as the answers to it quote it: the blocks joined by a space, line
 * breaks as spaces, a speech between quotes. The server and the client both call this one, so a
 * quote reads the same whoever computed it.
 */
export function excerptOf(blocks: readonly Block[]): string {
	const line = blocks
		.filter(isTextBlock)
		.map(({ type, text }) => (type === "speech" ? `“${text}”` : text))
		.join(" ")
		.replace(/\s+/gu, " ");
	const chars = Array.from(line);
	if (chars.length <= MAX_QUOTE_CHARS) return line;
	return `${chars.slice(0, MAX_QUOTE_CHARS - 1).join("")}…`;
}
