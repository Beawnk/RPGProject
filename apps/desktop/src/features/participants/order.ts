import type { Role, Seat } from "@rpg/core";
import { byArrival } from "@/lib/avatarTone";

/** One row of the participants list. */
export type ParticipantView = {
	id: string;
	displayName: string;
	role: Role;
	online: boolean;
	isMe: boolean;
};

export type GroupedSeats = {
	gm: ParticipantView | null;
	players: ParticipantView[];
};

const isActive = (seat: Seat) => seat.status === "active";

/**
 * D-14: the GM seat on its own, then the players in the order they arrived (byArrival, the same
 * order as the avatar colors). Nobody changes place when somebody goes offline. It is on trial:
 * if offline is hard to see with two computers, plan B is D-15 (offline at the end of the list).
 * Phase 2 D-23: an inactive seat is nobody at the table; it stays in the seat list only to name
 * its old messages.
 */
export function groupSeats(
	seats: readonly Seat[],
	online: readonly string[],
	mySeatId: string | null,
): GroupedSeats {
	const onlineSet = new Set(online);
	const views = seats
		.filter(isActive)
		.sort(byArrival)
		.map((seat): ParticipantView => ({
			id: seat.id,
			displayName: seat.displayName,
			role: seat.role,
			online: onlineSet.has(seat.id),
			isMe: seat.id === mySeatId,
		}));
	const players = views.filter((view) => view.role === "player");
	return { gm: views.find((view) => view.role === "gm") ?? null, players };
}

/** How many seats of the table are online (only active seats the list knows count). */
export function countOnline(seats: readonly Seat[], online: readonly string[]): number {
	const onlineSet = new Set(online);
	return seats.filter((seat) => isActive(seat) && onlineSet.has(seat.id)).length;
}
