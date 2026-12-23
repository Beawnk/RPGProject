import type { Role, Seat } from "@rpg/core";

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
 * D-15: the GM seat on its own; players online first, then by name (pt-BR collation, so
 * "Ágata" sorts with "Ana" and case does not matter). Ties keep the seat order. Phase 2 D-23: an
 * inactive seat is nobody at the table; it stays in the seat list only to name its old messages.
 */
export function groupSeats(
	seats: readonly Seat[],
	online: readonly string[],
	mySeatId: string | null,
): GroupedSeats {
	const onlineSet = new Set(online);
	const views = seats.filter(isActive).map((seat): ParticipantView => ({
		id: seat.id,
		displayName: seat.displayName,
		role: seat.role,
		online: onlineSet.has(seat.id),
		isMe: seat.id === mySeatId,
	}));
	const players = views
		.filter((view) => view.role === "player")
		.sort((a, b) => {
			if (a.online !== b.online) return a.online ? -1 : 1;
			return a.displayName.localeCompare(b.displayName, "pt-BR", { sensitivity: "base" });
		});
	return { gm: views.find((view) => view.role === "gm") ?? null, players };
}

/** How many seats of the table are online (only active seats the list knows count). */
export function countOnline(seats: readonly Seat[], online: readonly string[]): number {
	const onlineSet = new Set(online);
	return seats.filter((seat) => isActive(seat) && onlineSet.has(seat.id)).length;
}
