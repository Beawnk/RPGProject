import type { Chapter, Seat, TableEvent } from "@rpg/core";
import { dayLabel } from "@/lib/format";
import { strings } from "@/strings";

export type FeedRow =
	| { kind: "day"; key: string; label: string }
	/**
	 * Phase 2 UI-SPEC "Início e fim no feed": "Sessão {n} começou · {data}, {hora}", drawn right
	 * before the first event of the session. `seatId` is the anchor's author (follow-scroll).
	 */
	| { kind: "chapterStart"; key: string; number: number; openedAt: number; seatId: string }
	| { kind: "event"; key: string; event: TableEvent; authorName: string };

const STORY_TYPES: ReadonlySet<TableEvent["type"]> = new Set(["narration", "action", "speech"]);

/**
 * Rows of the feed (D-11: whole feed, oldest first, no grouping). `events` come sorted by seq
 * (mergeEvents). A day row goes before the first event and wherever the device's local calendar
 * day changes. Every author is the seat's current display name (D-07), "Alguém" when the seat
 * is gone. `now` is passed in so "Hoje"/"Ontem" are testable.
 *
 * FEED-06 (until plan 02-02 the story is one list): a `chapterStart` row goes right before the
 * first event of each chapter. A `chapter.opened` event anchors it and never becomes a row; a
 * migrated "Sessão 1" (no chapter.opened) is anchored by its first story message. The time comes
 * from the chapter list when it is known, else from the anchor event.
 */
export function buildFeedRows(
	events: readonly TableEvent[],
	seats: readonly Seat[],
	chapters: readonly Chapter[],
	now: number,
): FeedRow[] {
	const names = new Map(seats.map((seat) => [seat.id, seat.displayName]));
	const openedAt = new Map(chapters.map((chapter) => [chapter.number, chapter.openedAt]));
	const started = new Set<number>();
	const rows: FeedRow[] = [];
	let currentDay: string | null = null;
	for (const event of events) {
		const day = new Date(event.createdAt).toDateString();
		if (day !== currentDay) {
			currentDay = day;
			rows.push({ kind: "day", key: `day-${day}`, label: dayLabel(event.createdAt, now) });
		}
		const chapter = event.chapterNumber;
		if (chapter !== null && !started.has(chapter)) {
			started.add(chapter);
			rows.push({
				kind: "chapterStart",
				key: `chapter-${chapter}`,
				number: chapter,
				openedAt: openedAt.get(chapter) ?? event.createdAt,
				seatId: event.seatId,
			});
		}
		if (event.type === "chapter.opened") continue;
		rows.push({
			kind: "event",
			key: `event-${event.seq}`,
			event,
			authorName: names.get(event.seatId) ?? strings.feed.unknownAuthor,
		});
	}
	return rows;
}

/** True once the chapter has any narration, action or speech (otherwise its empty state shows). */
export function hasStoryMessages(events: readonly TableEvent[], chapterNumber: number): boolean {
	return events.some(
		(event) => event.chapterNumber === chapterNumber && STORY_TYPES.has(event.type),
	);
}

/** The author of a row (null for a day divider): the follow-scroll treats one's own rows apart. */
export function rowAuthor(row: FeedRow): string | null {
	if (row.kind === "day") return null;
	return row.kind === "chapterStart" ? row.seatId : row.event.seatId;
}
