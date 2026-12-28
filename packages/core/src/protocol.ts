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
 * The version of the frames below. The page declares it in the address of its socket, and the room
 * refuses or closes a socket of any other one: there is no support for an older version (Phase 3
 * D-36). It goes up whenever a frame changes shape. scripts/smoke.mjs and scripts/ui-measure.mjs
 * keep a copy of the number.
 */
export const PROTOCOL_VERSION = 3;

/**
 * Everything the server pushes over a table's WebSocket (PROTOCOL_VERSION). The client
 * validates each message with this schema and ignores anything that does not match (T-06-08).
 * Commands never travel on the socket: they go over HTTP.
 */
export const serverMessageSchema = z.discriminatedUnion("type", [
	/** Only what the receiving seat may see (visibleTo). */
	z.object({
		v: z.literal(PROTOCOL_VERSION),
		type: z.literal("events"),
		events: tableEventSchema.array(),
	}),
	/** The whole seat list after a join or a rename, ordered by its revision. */
	z.object({ v: z.literal(PROTOCOL_VERSION), type: z.literal("seats"), seats: seatListSchema }),
	/** D-14: seat ids with the table open right now (sorted; never stored). */
	z.object({
		v: z.literal(PROTOCOL_VERSION),
		type: z.literal("presence"),
		online: z.string().array(),
	}),
	/**
	 * FEED-06: the whole chapter list after any chapter change, sent before that change's events
	 * (a client learns a chapter exists before its first event).
	 */
	z.object({
		v: z.literal(PROTOCOL_VERSION),
		type: z.literal("chapters"),
		chapters: chapterListSchema,
	}),
]);

export type ServerMessage = z.infer<typeof serverMessageSchema>;
