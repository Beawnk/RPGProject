import { z } from "./zod";
import { clientCmdIdSchema, uuidSchema } from "./commands";
import { tableEventSchema, type TableEvent } from "./events";
import {
	MAX_MESSAGE_CHARS,
	MAX_PLAYERS,
	MESSAGE_COUNTER_FROM,
	MESSAGE_COUNTER_LIVE_FROM,
} from "./limits";
import type { SeatAction } from "./seats";
import { countChars, normalizeText } from "./text";

/** D-08, D-09: the three kinds of story message a seat can post. */
export const messageTypeSchema = z.enum(["narration", "action", "speech"]);

/**
 * D-12: message text after normalizeText (CRLF → LF, trimmed), between 1 and MAX_MESSAGE_CHARS
 * code points. The composer counter uses the same countChars (Pitfall 10).
 */
export const messageTextSchema = z
	.string()
	.transform(normalizeText)
	.refine((text) => {
		const length = countChars(text);
		return length >= 1 && length <= MAX_MESSAGE_CHARS;
	});

/**
 * FEED-04: the seats a message is whispered to; [] is the whole table. Shape only: the room
 * checks the ids against its own seats (validateRecipients).
 */
export const recipientsSchema = uuidSchema.array().max(MAX_PLAYERS);

/**
 * Body of POST /api/tables/:tableId/messages, one shape per channel (any other field is
 * rejected). `to` is required on purpose (T-02-04-02): a client that forgets it is refused,
 * instead of sending a secret to the whole table. FEED-03, Phase 2 D-05: a Conversa message has no type, it is always `ooc`.
 */
export const postMessageSchema = z.discriminatedUnion("channel", [
	z
		.object({
			channel: z.literal("story"),
			type: messageTypeSchema,
			text: messageTextSchema,
			to: recipientsSchema,
			clientCmdId: clientCmdIdSchema,
		})
		.strict(),
	z
		.object({
			channel: z.literal("conversation"),
			text: messageTextSchema,
			to: recipientsSchema,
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
/** The event types a posted message can be stored as. */
export type PostedEventType = MessageType | "ooc";
export type PostedMessage = z.infer<typeof postedMessageSchema>;

const ACTION_FOR: Record<PostedEventType, SeatAction> = {
	narration: "post:narration",
	action: "post:action",
	speech: "post:speech",
	ooc: "post:ooc",
};

/** The event type a post is stored as: its own type in the story, `ooc` in the Conversa. */
export function postedEventType(input: PostMessageInput): PostedEventType {
	return input.channel === "story" ? input.type : "ooc";
}

/**
 * IN-03: whether a repeated clientCmdId is a retry of the stored message (same type, text and
 * people, in any order). `stored` is the row as it was first written, so a later edit does not
 * turn a retry into another message.
 */
export function isSameMessage(
	stored: Pick<TableEvent, "type" | "body" | "audience">,
	input: PostMessageInput,
): boolean {
	const people = (ids: readonly string[]) => JSON.stringify([...ids].sort());
	const storedTo = stored.audience.kind === "whisper" ? stored.audience.to : [];
	return (
		stored.type === postedEventType(input) &&
		stored.body === input.text &&
		people(storedTo) === people(input.to)
	);
}

/** The seat permission (core `can`) that posting this message type needs. */
export function actionForMessageType(type: PostedEventType): SeatAction {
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

/** D-12 composer counter state for a text, from the same count the server schema uses. */
export function messageCounter(text: string): MessageCounter {
	const count = countChars(text);
	return {
		count,
		visible: count >= MESSAGE_COUNTER_FROM,
		live: count >= MESSAGE_COUNTER_LIVE_FROM,
		over: count > MAX_MESSAGE_CHARS,
		excess: Math.max(0, count - MAX_MESSAGE_CHARS),
		sendable: count >= 1 && count <= MAX_MESSAGE_CHARS,
	};
}
