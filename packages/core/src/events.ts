import { z } from "./zod";
import { chapterListSchema } from "./chapters";
import { seatSchema } from "./seats";

export const eventTypeSchema = z.enum([
	"table.created",
	"member.joined",
	"narration",
	"action",
	"speech",
	// FEED-06: chapter lifecycle. chapter.opened stays in the log (history, idempotency) but is
	// never a feed row; closed and reopened are drawn as system lines at their seq.
	"chapter.opened",
	"chapter.closed",
	"chapter.reopened",
]);

/** One row of a table's append-only feed. `seq` is assigned by the server and orders the feed. */
export const tableEventSchema = z.object({
	seq: z.number().int().positive(),
	type: eventTypeSchema,
	seatId: z.string(),
	body: z.string(),
	createdAt: z.number().int(),
	/** The chapter the event belongs to; null for table-level (system) events. */
	chapterNumber: z.number().int().positive().nullable(),
});

export type EventType = z.infer<typeof eventTypeSchema>;
export type TableEvent = z.infer<typeof tableEventSchema>;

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

/** D-11: the whole feed of a table, read when a table opens or a connection comes back. */
export const snapshotSchema = z.object({
	table: z.object({ id: z.string(), name: z.string(), createdAt: z.number().int() }),
	mySeatId: z.string(),
	seats: seatSchema.array(),
	events: tableEventSchema.array(),
	/** FEED-06: every chapter of the table with the room's chapter revision. */
	chapters: chapterListSchema,
});

export type Snapshot = z.infer<typeof snapshotSchema>;
