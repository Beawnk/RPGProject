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

export type SeatAction =
	"post:narration" | "post:action" | "post:speech" | "invite:manage" | "chapter:manage";

const ALLOWED: Record<Role, readonly SeatAction[]> = {
	// Phase 2 D-19: opening, closing, reopening and titling chapters is a command of the gm role,
	// not of a screen, so a seat with kind "ai" can call it too.
	gm: ["post:narration", "invite:manage", "chapter:manage"],
	player: ["post:action", "post:speech"],
};

/** D-09: what each seat may do. The server is the only place where this decides anything. */
export function can(seat: Pick<Seat, "role">, action: SeatAction): boolean {
	return ALLOWED[seat.role].includes(action);
}
