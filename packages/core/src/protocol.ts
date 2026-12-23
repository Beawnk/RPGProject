import { z } from "./zod";
import { chapterListSchema } from "./chapters";
import { tableEventSchema } from "./events";
import { seatListSchema } from "./seats";

/**
 * Phase 2 D-22: the close code of a socket whose seat went to another device. The one it leaves
 * has nothing to reconnect to.
 */
export const SEAT_MOVED_CLOSE = 4001;

/**
 * Everything the server pushes over a table's WebSocket (version 2). The client validates
 * each message with this schema and ignores anything that does not match (T-06-08).
 * Commands never travel on the socket: they go over HTTP.
 */
export const serverMessageSchema = z.discriminatedUnion("type", [
	/** Only what the receiving seat may see (visibleTo). */
	z.object({ v: z.literal(2), type: z.literal("events"), events: tableEventSchema.array() }),
	/** The whole seat list after a join or a rename, ordered by its revision. */
	z.object({ v: z.literal(2), type: z.literal("seats"), seats: seatListSchema }),
	/** D-14: seat ids with the table open right now (sorted; never stored). */
	z.object({ v: z.literal(2), type: z.literal("presence"), online: z.string().array() }),
	/**
	 * FEED-06: the whole chapter list after any chapter change, sent before that change's events
	 * (a client learns a chapter exists before its first event).
	 */
	z.object({ v: z.literal(2), type: z.literal("chapters"), chapters: chapterListSchema }),
]);

export type ServerMessage = z.infer<typeof serverMessageSchema>;
