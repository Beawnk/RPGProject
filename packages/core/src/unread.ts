import { z } from "./zod";
import type { Snapshot, TableEvent } from "./events";
import { UNREAD_CAP } from "./limits";
import type { FeedState } from "./sync";

/**
 * Body of POST /read-cursor (FEED-03, Phase 2 D-29): the last seq this seat has seen in a channel.
 * Only the Conversa has a cursor in this phase.
 */
export const readCursorSchema = z
	.object({ channel: z.literal("conversation"), seq: z.number().int().nonnegative() })
	.strict();
/** 200 answer of POST /read-cursor: the cursor as stored, which never moves back. */
export const readCursorResultSchema = z.object({ seq: z.number().int().nonnegative() });

export type ReadCursorInput = z.infer<typeof readCursorSchema>;
export type ReadCursorResult = z.infer<typeof readCursorResultSchema>;

/** A count of the server: the unread messages from the cursor up to `throughSeq`. */
export type UnreadBase = { count: number; throughSeq: number };

/** What a client holds about its own reading of the Conversa; null until a snapshot arrives. */
export type ConversationReading = {
	conversationCursor: number | null;
	unreadBase: UnreadBase | null;
};

export const nothingRead: ConversationReading = { conversationCursor: null, unreadBase: null };

/**
 * FEED-03: the messages of the Conversa above the cursor written by somebody else. System lines,
 * edits and the viewer's own messages are not news. `events` holds only what the viewer may see.
 */
export function countUnread(
	events: readonly TableEvent[],
	cursor: number,
	viewerId: string,
): number {
	return events.filter(
		(event) =>
			event.type === "message" &&
			event.chapterNumber === null &&
			event.seq > cursor &&
			event.seatId !== viewerId,
	).length;
}

/**
 * The server's count plus what arrived after it, up to UNREAD_CAP. `events` may repeat what the
 * server already counted (everything up to `throughSeq`): it is not counted twice.
 */
export function unreadTotal({
	base,
	events,
	cursor,
	viewerId,
}: {
	base: UnreadBase;
	events: readonly TableEvent[];
	cursor: number;
	viewerId: string;
}): number {
	const later = countUnread(events, Math.max(cursor, base.throughSeq), viewerId);
	return Math.min(UNREAD_CAP, base.count + later);
}

/** UI-SPEC "Não lidas": no pill at 0, "1" to "9", then "9+". */
export function unreadLabel(count: number): string | null {
	if (count <= 0) return null;
	return count < UNREAD_CAP ? String(count) : `${UNREAD_CAP - 1}+`;
}

/**
 * The count that came with a snapshot or a catch-up page. When this client has read further than
 * the cursor it was made with (the request that says so is still on its way, or failed), what it
 * holds is newer: the messages above its own cursor are counted as they enter the window.
 */
export function takeServerCount(
	held: ConversationReading,
	server: Pick<Snapshot, "conversationCursor" | "conversationUnread" | "headSeq">,
): ConversationReading {
	if (held.conversationCursor !== null && held.conversationCursor > server.conversationCursor) {
		return held;
	}
	return {
		conversationCursor: server.conversationCursor,
		unreadBase: { count: server.conversationUnread, throughSeq: server.headSeq },
	};
}

/** The person saw everything up to `seq`. Only moves forward, like the server's cursor. */
export function readThrough(held: ConversationReading, seq: number): ConversationReading {
	if (held.conversationCursor === null || seq <= held.conversationCursor) return held;
	return { conversationCursor: seq, unreadBase: { count: 0, throughSeq: seq } };
}

/**
 * The seq to mark as read when the person is at the end of the Conversa, or null when there is
 * nothing new. Never above the sync cursor: while a drop is being recovered, a live message can
 * be on screen before older ones that were missed, and those have not been seen.
 */
export function seqToRead(
	{ conversation, syncedThrough }: Pick<FeedState, "conversation" | "syncedThrough">,
	{ conversationCursor, unreadBase }: ConversationReading,
	viewerId: string,
): number | null {
	if (!conversation || syncedThrough === null) return null;
	if (conversationCursor === null || unreadBase === null) return null;
	const { events } = conversation;
	const cursor = conversationCursor;
	if (unreadTotal({ base: unreadBase, events, cursor, viewerId }) === 0) return null;
	const seen = events.filter((event) => event.seq <= syncedThrough).at(-1);
	return seen && seen.seq > cursor ? seen.seq : null;
}
