import { z } from "./zod";

export const roleSchema = z.enum(["gm", "player"]);
export const seatKindSchema = z.enum(["human", "ai"]);
/** Phase 2 D-23: an inactive seat keeps the name of its old messages and receives nothing. */
export const seatStatusSchema = z.enum(["active", "inactive"]);

/** The GM is a seat too (role gm, kind human | ai), so an AI can occupy it in v2. */
export const seatSchema = z.object({
	id: z.string(),
	role: roleSchema,
	kind: seatKindSchema,
	displayName: z.string(),
	joinedAt: z.number().int(),
	status: seatStatusSchema,
});

/**
 * Every seat of the table as the room sends it (snapshot and `seats` push). `revision` is read
 * together with the rows and bumped in the same transaction as every change (join, rename), so a
 * client orders two lists with isNewerRevision and a late answer never brings back an old name.
 */
export const seatListSchema = z.object({
	revision: z.number().int().nonnegative(),
	items: seatSchema.array(),
});

export type Role = z.infer<typeof roleSchema>;
export type SeatKind = z.infer<typeof seatKindSchema>;
export type SeatStatus = z.infer<typeof seatStatusSchema>;
export type Seat = z.infer<typeof seatSchema>;
export type SeatList = z.infer<typeof seatListSchema>;

export type SeatAction =
	| "post:narration"
	| "post:action"
	| "post:speech"
	| "post:ooc"
	| "invite:manage"
	| "seat:recover"
	| "chapter:manage";

const ALLOWED: Record<Role, readonly SeatAction[]> = {
	// Phase 2 D-19: opening, closing, reopening and titling chapters is a command of the gm role,
	// not of a screen, so a seat with kind "ai" can call it too. D-05: everyone writes in the
	// Conversa. D-20: only the gm makes the code that gives a player's seat back.
	gm: ["post:narration", "post:ooc", "invite:manage", "seat:recover", "chapter:manage"],
	player: ["post:action", "post:speech", "post:ooc"],
};

/** D-09: what each seat may do. The server is the only place where this decides anything. */
export function can(seat: Pick<Seat, "role">, action: SeatAction): boolean {
	return ALLOWED[seat.role].includes(action);
}
