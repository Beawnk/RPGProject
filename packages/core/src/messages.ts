import { z } from "./zod";
import {
	messageChars,
	messageTextSchema,
	sameBlocks,
	textsOf,
	type Block,
	type TextBlockType,
} from "./blocks";
import { clientCmdIdSchema, uuidSchema } from "./commands";
import { tableEventSchema, type StoredEvent, type TableEvent } from "./events";
import {
	MAX_BLOCKS,
	MAX_MESSAGE_CHARS,
	MAX_PLAYERS,
	MESSAGE_COUNTER_FROM,
	MESSAGE_COUNTER_LIVE_FROM,
} from "./limits";
import type { SeatAction } from "./seats";

/** D-08, D-09: the three kinds of block a seat can post in the story. */
export const messageTypeSchema = z.enum(["narration", "action", "speech"]);

const storyBlockSchema = z.object({ type: messageTypeSchema, text: messageTextSchema }).strict();
const conversationBlockSchema = z
	.object({ type: z.literal("ooc"), text: messageTextSchema })
	.strict();

/** Phase 2.1 D-03: the limit of a message is on the sum of its texts. */
export const withinMessageLimit = (texts: readonly string[]): boolean =>
	messageChars(texts) <= MAX_MESSAGE_CHARS;

/** Actions and speeches go together, in any number and order; a narration is always alone. */
const blocksFitTogether = (blocks: readonly Block[]): boolean =>
	blocks.length === 1 || blocks.every((block) => block.type !== "narration");

/**
 * FEED-04: the seats a message is whispered to; [] is the whole table. Shape only: the room
 * checks the ids against its own seats (validateRecipients).
 */
export const recipientsSchema = uuidSchema.array().max(MAX_PLAYERS);

/**
 * FEED-11: the seq of the message this one answers, or null. Shape only: the room decides whether it
 * may be answered (replyAllowed).
 */
const replyToSchema = z.number().int().positive().nullable();

/**
 * Body of POST /api/tables/:tableId/messages, one shape per channel (any other field is
 * rejected). `to` is required on purpose (T-02-04-02): a client that forgets it is refused,
 * instead of sending a secret to the whole table. `replyTo` is required for the same reason: an
 * answer never goes out as a common message in silence. FEED-10: `blocks` is the whole message, in
 * order. FEED-03, Phase 2 D-05: a Conversa message is one block, always `ooc`.
 */
export const postMessageSchema = z.discriminatedUnion("channel", [
	z
		.object({
			channel: z.literal("story"),
			blocks: storyBlockSchema.array().min(1).max(MAX_BLOCKS),
			to: recipientsSchema,
			replyTo: replyToSchema,
			clientCmdId: clientCmdIdSchema,
		})
		.strict()
		.refine(({ blocks }) => withinMessageLimit(textsOf(blocks)) && blocksFitTogether(blocks)),
	z
		.object({
			channel: z.literal("conversation"),
			blocks: conversationBlockSchema.array().length(1),
			to: recipientsSchema,
			replyTo: replyToSchema,
			clientCmdId: clientCmdIdSchema,
		})
		.strict(),
]);

/** 201 answer of POST /messages and of an edit: the stored event (the same one on a retry). */
export const postedMessageSchema = z.object({ event: tableEventSchema });
/** 200 answer of POST /ws-ticket. */
export const wsTicketSchema = z.object({ ticket: z.string() });

export type MessageType = z.infer<typeof messageTypeSchema>;
export type PostMessageInput = z.infer<typeof postMessageSchema>;
/** Where a message goes: the story of the open chapter, or the table's Conversa. */
export type Channel = PostMessageInput["channel"];
export type PostedMessage = z.infer<typeof postedMessageSchema>;

const ACTION_FOR: Record<TextBlockType, SeatAction> = {
	narration: "post:narration",
	action: "post:action",
	speech: "post:speech",
	ooc: "post:ooc",
};

/** Where an event lives: with no chapter, in the Conversa. */
export function channelOf(event: Pick<TableEvent, "chapterNumber">): Channel {
	return event.chapterNumber === null ? "conversation" : "story";
}

/**
 * IN-03: whether a repeated clientCmdId is a retry of the stored message: the same blocks in the
 * same order, for the same people in any order, answering the same message. `stored` is the row as
 * it was first written, so a later edit does not turn a retry into another message.
 */
export function isSameMessage(
	stored: Pick<StoredEvent, "type" | "blocks" | "audience" | "replyTo">,
	input: PostMessageInput,
): boolean {
	const people = (ids: readonly string[]) => JSON.stringify([...ids].sort());
	const storedTo = stored.audience.kind === "whisper" ? stored.audience.to : [];
	return (
		stored.type === "message" &&
		sameBlocks(stored.blocks, input.blocks) &&
		people(storedTo) === people(input.to) &&
		stored.replyTo === input.replyTo
	);
}

/** The seat permission (core `can`) that posting a block of this type needs. */
export function actionForBlock(type: TextBlockType): SeatAction {
	return ACTION_FOR[type];
}

export interface MessageCounter {
	/** Code points after normalizeText, exactly as the server counts them. */
	count: number;
	/** Show the counter (from 80% of the limit). */
	visible: boolean;
	/** Announce it to screen readers (from 95% of the limit). */
	live: boolean;
	/** Above the limit: the server would refuse it. */
	over: boolean;
	/** How many characters above the limit (0 when within it). */
	excess: number;
	/** Not empty and within the limit. */
	sendable: boolean;
}

/**
 * D-12, Phase 2.1 D-03: composer counter state for the texts of a message, from the same count the
 * server schema uses.
 */
export function messageCounter(texts: readonly string[]): MessageCounter {
	const count = messageChars(texts);
	return {
		count,
		visible: count >= MESSAGE_COUNTER_FROM,
		live: count >= MESSAGE_COUNTER_LIVE_FROM,
		over: count > MAX_MESSAGE_CHARS,
		excess: Math.max(0, count - MAX_MESSAGE_CHARS),
		sendable: count >= 1 && count <= MAX_MESSAGE_CHARS,
	};
}
