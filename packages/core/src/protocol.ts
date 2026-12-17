import { z } from "./zod";
import { tableEventSchema } from "./events";
import { seatSchema } from "./seats";

/**
 * Everything the server pushes over a table's WebSocket (version 1). The client validates
 * each message with this schema and ignores anything that does not match (T-06-08).
 * Commands never travel on the socket: they go over HTTP.
 */
export const serverMessageSchema = z.discriminatedUnion("type", [
	z.object({ v: z.literal(1), type: z.literal("events"), events: tableEventSchema.array() }),
	z.object({ v: z.literal(1), type: z.literal("seats"), seats: seatSchema.array() }),
	/** D-14: seat ids with the table open right now (sorted; never stored). */
	z.object({ v: z.literal(1), type: z.literal("presence"), online: z.string().array() }),
]);

export type ServerMessage = z.infer<typeof serverMessageSchema>;
