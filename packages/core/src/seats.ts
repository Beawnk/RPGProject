import { z } from "./zod";

export const roleSchema = z.enum(["gm", "player"]);
export const seatKindSchema = z.enum(["human", "ai"]);

/** The GM is a seat too (role gm, kind human | ai), so an AI can occupy it in v2. */
export const seatSchema = z.object({
	id: z.string(),
	role: roleSchema,
	kind: seatKindSchema,
	displayName: z.string(),
	joinedAt: z.number().int(),
});

export type Role = z.infer<typeof roleSchema>;
export type SeatKind = z.infer<typeof seatKindSchema>;
export type Seat = z.infer<typeof seatSchema>;
