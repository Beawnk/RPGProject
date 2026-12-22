import type { Chapter, FeedPage, Seat, TableEvent } from "@rpg/core";
import { dayLabel } from "@/lib/format";
import { strings } from "@/strings";

export type FeedRow =
	| { kind: "day"; key: string; label: string }
	/** Phase 2 UI-SPEC "Início e fim no feed": "Sessão {n} começou · {data}, {hora}". */
	| { kind: "chapterStart"; key: string; number: number; openedAt: number }
	| { kind: "event"; key: string; event: TableEvent; authorName: string };

const STORY_TYPES: ReadonlySet<TableEvent["type"]> = new Set(["narration", "action", "speech"]);

/**
 * Rows of one session's window, oldest first (Phase 2 D-13: one chat per session). When nothing
 * comes before the window the first row is the session's start line; its time comes from the
 * chapter, and `chapter.opened` never becomes a row. A day row goes before the first event and
 * wherever the device's local calendar day changes. Every author is the seat's current display
 * name (D-07), "Alguém" when the seat is gone; inactive seats still name their old messages.
 * The Conversa uses the same rows with `chapter` null: it has no session lines (D-08).
 * `now` is passed in so "Hoje"/"Ontem" are testable.
 */
export function buildFeedRows(
	page: Pick<FeedPage, "events" | "hasMoreBefore">,
	chapter: Pick<Chapter, "number" | "openedAt"> | null,
	seats: readonly Seat[],
	now: number,
): FeedRow[] {
	const names = new Map(seats.map((seat) => [seat.id, seat.displayName]));
	const rows: FeedRow[] = [];
	if (chapter && !page.hasMoreBefore) {
		rows.push({
			kind: "chapterStart",
			key: `chapter-${chapter.number}`,
			number: chapter.number,
			openedAt: chapter.openedAt,
		});
	}
	let currentDay: string | null = null;
	for (const event of page.events) {
		if (event.type === "chapter.opened") continue;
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

/** True once the session has any narration, action or speech (otherwise its empty state shows). */
export function hasStoryMessages(story: Pick<FeedPage, "events" | "hasMoreBefore">): boolean {
	return story.hasMoreBefore || story.events.some((event) => STORY_TYPES.has(event.type));
}

/** True once somebody wrote in the Conversa (the table's own lines do not count). */
export function hasConversationMessages(
	conversation: Pick<FeedPage, "events" | "hasMoreBefore">,
): boolean {
	return conversation.hasMoreBefore || conversation.events.some((event) => event.type === "ooc");
}

/** The author of a row (null for a divider or start line): own rows always scroll to the end. */
export function rowAuthor(row: FeedRow): string | null {
	return row.kind === "event" ? row.event.seatId : null;
}
