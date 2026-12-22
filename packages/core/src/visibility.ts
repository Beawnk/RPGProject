import { z } from "./zod";
import { MAX_PLAYERS } from "./limits";
import { fail, ok, type Result } from "./result";
import type { Role, Seat } from "./seats";

/**
 * Phase 2 D-01 to D-03: who an event was sent to, as the author chose it. `to` holds the chosen
 * seats and never the author. The GM is there only when chosen: that the GM reads every whisper
 * is a rule of visibleTo, not data, so changing it needs no migration.
 */
export const audienceSchema = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("table") }),
	z.object({ kind: z.literal("whisper"), to: z.string().array().min(1).max(MAX_PLAYERS) }),
]);

export type Audience = z.infer<typeof audienceSchema>;
/** The seat a record would be sent to. */
export type Viewer = { id: string; role: Role };

/**
 * ACCS-06, Phase 2 D-01 and D-25: the only place that decides whether a seat may receive a
 * record. The room calls it on every outbound event, live and read.
 */
export function visibleTo(record: { seatId: string; audience: Audience }, viewer: Viewer): boolean {
	if (record.audience.kind === "table") return true;
	if (viewer.role === "gm") return true;
	return record.seatId === viewer.id || record.audience.to.includes(viewer.id);
}

/**
 * FEED-04, D-01: a whisper the GM receives only because the GM reads everything, being neither its
 * author nor one of its recipients. It arranges what a seat already got (the GM's "História" and
 * "Sussurros" tabs) and never decides what a seat receives: that is visibleTo alone.
 */
export function isOverheard(
	record: { seatId: string; audience: Audience },
	viewer: Viewer,
): boolean {
	if (viewer.role !== "gm" || record.audience.kind !== "whisper") return false;
	return record.seatId !== viewer.id && !record.audience.to.includes(viewer.id);
}

/**
 * Phase 2 D-01, D-02, D-25: turns the ids a client chose into the audience the event stores. An
 * empty list is the whole table. Anything else must be 1 to MAX_PLAYERS different active seats
 * of this table, without the author; the ids are untrusted, so one wrong id refuses the message
 * instead of being dropped. The GM is never added here: visibleTo already lets the GM read it.
 */
export function validateRecipients(
	seats: readonly Pick<Seat, "id" | "status">[],
	authorSeatId: string,
	to: readonly string[],
): Result<Audience> {
	if (to.length === 0) return ok({ kind: "table" });
	if (to.length > MAX_PLAYERS || new Set(to).size !== to.length) return fail("invalid_input");
	const active = new Set(seats.filter((seat) => seat.status === "active").map((seat) => seat.id));
	if (!to.every((id) => id !== authorSeatId && active.has(id))) return fail("invalid_input");
	return ok({ kind: "whisper", to: [...to].sort() });
}
