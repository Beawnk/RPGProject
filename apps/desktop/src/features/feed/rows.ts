import type { Seat, TableEvent } from "@rpg/core";
import { dayLabel } from "@/lib/format";
import { strings } from "@/strings";

export type FeedRow =
	| { kind: "day"; key: string; label: string }
	| { kind: "event"; key: string; event: TableEvent; authorName: string };

const STORY_TYPES: ReadonlySet<TableEvent["type"]> = new Set(["narration", "action", "speech"]);

/**
 * Rows of the feed (D-11: whole feed, oldest first, no grouping). `events` come sorted by seq
 * (mergeEvents). A day row goes before the first event and wherever the device's local calendar
 * day changes. Every author is the seat's current display name (D-07), "Alguém" when the seat
 * is gone. `now` is passed in so "Hoje"/"Ontem" are testable.
 */
export function buildFeedRows(
	events: readonly TableEvent[],
	seats: readonly Seat[],
	now: number,
): FeedRow[] {
	const names = new Map(seats.map((seat) => [seat.id, seat.displayName]));
	const rows: FeedRow[] = [];
	let currentDay: string | null = null;
	for (const event of events) {
		const day = new Date(event.createdAt).toDateString();
		if (day !== currentDay) {
			currentDay = day;
			rows.push({ kind: "day", key: `day-${day}`, label: dayLabel(event.createdAt, now) });
		}
		rows.push({
			kind: "event",
			key: `event-${event.seq}`,
			event,
			authorName: names.get(event.seatId) ?? strings.feed.unknownAuthor,
		});
	}
	return rows;
}

/** True once the table has any narration, action or speech (otherwise the empty state shows). */
export function hasStoryMessages(events: readonly TableEvent[]): boolean {
	return events.some((event) => STORY_TYPES.has(event.type));
}
