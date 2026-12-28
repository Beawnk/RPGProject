import { z } from "./zod";
import { blocksSchema } from "./blocks";
import { chapterListSchema } from "./chapters";
import { UNREAD_CAP } from "./limits";
import { seatListSchema } from "./seats";
import { audienceSchema } from "./visibility";

export const eventTypeSchema = z.enum([
	"table.created",
	"member.joined",
	// ACCS-05, Phase 2 D-34: a recovery code took this seat to another device. A line of the
	// Conversa for everybody, so a move is never silent. It says nothing about the devices.
	"seat.recovered",
	// FEED-10, Phase 2.1 D-01: what somebody wrote, in the story or (with no chapter) in the
	// Conversa. One event and one seq, however many `blocks` it has, so nothing lands inside it.
	"message",
	// FEED-06: chapter lifecycle. chapter.opened stays in the log (history, idempotency) but is
	// never a feed row; closed and reopened are drawn as system lines at their seq.
	"chapter.opened",
	"chapter.closed",
	"chapter.reopened",
	// FEED-05, Phase 2 D-12: the new texts (`blocks`, the text ones only) of the message in
	// `targetSeq`. The original stays as it was written; applyEdits (edits.ts) puts them together.
	"message.edited",
]);

/**
 * FEED-11, Phase 2.1 D-11: the message an answer is about, as its reader may see it. The text is the
 * one of now, computed on every exit of the server and never stored. `textSeq` is the event that
 * wrote it (the message, or its newest edit), so a client can tell which of two texts is newer.
 */
export const quoteSchema = z.object({
	seq: z.number().int().positive(),
	seatId: z.string(),
	excerpt: z.string(),
	textSeq: z.number().int().positive(),
});

/** One row of a table's append-only feed. `seq` is assigned by the server and orders the feed. */
export const tableEventSchema = z.object({
	seq: z.number().int().positive(),
	type: eventTypeSchema,
	seatId: z.string(),
	/** What was written, in order; [] for the lines of the system, which have no text. */
	blocks: blocksSchema,
	createdAt: z.number().int(),
	/** The chapter the event belongs to; null for table-level (system) events. */
	chapterNumber: z.number().int().positive().nullable(),
	/** Who it was sent to; visibleTo turns this into who receives it. */
	audience: audienceSchema,
	/** The event this one changes (an edit), else null. */
	targetSeq: z.number().int().positive().nullable(),
	/**
	 * What this message answers, or null. Null also for a reader who never got that message: then
	 * nothing here tells the answer from a common message.
	 */
	reply: quoteSchema.nullable(),
});

export type EventType = z.infer<typeof eventTypeSchema>;
export type Quote = z.infer<typeof quoteSchema>;
/** An event as one reader gets it. */
export type TableEvent = z.infer<typeof tableEventSchema>;
/**
 * An event as the room stores it: the bare seq of what it answers, and no quote. It is another type
 * on purpose, because that seq must never leave the room (T-02.1-06-03): only wireEvent
 * (replies.ts) turns one into the other, and an exit that forgets it does not compile.
 */
export type StoredEvent = Omit<TableEvent, "reply"> & { replyTo: number | null };

/**
 * Types that are not rows of the feed, so no page counts them. Live frames and the catch-up still
 * carry them, and a page brings the newest edit of each of its messages beside its rows.
 */
export const NOT_IN_PAGES: readonly EventType[] = ["chapter.opened", "message.edited"];

/**
 * Merges two lists of events: one entry per seq (the incoming copy wins), sorted by seq.
 * Used by every reducer so snapshot and live events never duplicate or reorder the feed.
 */
export function mergeEvents(
	current: readonly TableEvent[],
	incoming: readonly TableEvent[],
): TableEvent[] {
	const bySeq = new Map<number, TableEvent>();
	for (const event of current) bySeq.set(event.seq, event);
	for (const event of incoming) bySeq.set(event.seq, event);
	return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}

/**
 * Phase 2 D-13: a window of the feed, oldest first, holding only what the reader may see. The
 * `hasMore` flags count visible rows only. The cursors are the seq of the first and last row the
 * page read returned (null for an empty page). Among the events there is also the newest edit of
 * each row, whatever its seq, so an old page shows the text as it is now; it never counts for the
 * flags nor for the cursors.
 */
export const feedPageSchema = z.object({
	events: tableEventSchema.array(),
	hasMoreBefore: z.boolean(),
	hasMoreAfter: z.boolean(),
	beforeCursor: z.number().int().positive().nullable(),
	afterCursor: z.number().int().positive().nullable(),
});

/**
 * FEED-03, Phase 2 D-29: what the reader has not seen in the Conversa, in the snapshot and in each
 * catch-up page: their own read cursor, and how many visible messages of others are above it (up
 * to UNREAD_CAP), all of them read at the instant of `headSeq`. Never about another seat.
 */
export const conversationReadFields = {
	conversationCursor: z.number().int().nonnegative(),
	conversationUnread: z.number().int().min(0).max(UNREAD_CAP),
};

/**
 * Phase 2 D-13, D-33: what a seat needs to open a table: the end of the current chapter (`story`,
 * null when the table has no chapter), the end of the Conversa, both lists with their revisions,
 * and `headSeq`, the newest seq of the table at the instant of the read (visible or not).
 */
export const snapshotSchema = z.object({
	table: z.object({ id: z.string(), name: z.string(), createdAt: z.number().int() }),
	mySeatId: z.string(),
	seats: seatListSchema,
	/** FEED-06: every chapter of the table with the room's chapter revision. */
	chapters: chapterListSchema,
	headSeq: z.number().int().nonnegative(),
	story: z.object({ chapterNumber: z.number().int().positive(), page: feedPageSchema }).nullable(),
	conversation: feedPageSchema,
	...conversationReadFields,
});

export type FeedPage = z.infer<typeof feedPageSchema>;
export type Snapshot = z.infer<typeof snapshotSchema>;
