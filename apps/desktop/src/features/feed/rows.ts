import {
	applyEdits,
	isEdit,
	isOverheard,
	type Chapter,
	type CurrentEvent,
	type FeedPage,
	type Seat,
	type TableEvent,
	type Viewer,
} from "@rpg/core";
import { dayLabel } from "@/lib/format";
import { strings } from "@/strings";

export type FeedRow =
	| { kind: "day"; key: string; label: string }
	/** Phase 2 UI-SPEC "Início e fim no feed": "Sessão {n} começou · {data}, {hora}". */
	| { kind: "chapterStart"; key: string; number: number; openedAt: number }
	/** The event as it reads now: an edit is part of its message, never a row (FEED-05). */
	| { kind: "event"; key: string; event: CurrentEvent; authorName: string }
	/**
	 * Whispers between the same players, side by side in the GM's "História", without their text.
	 * `key` follows the newest of them: a page of older ones leaves it alone (the reading position
	 * holds on to it), and a live one makes it a new last row ("Novas mensagens").
	 */
	| { kind: "whisperGroup"; key: string; names: string[]; count: number; seqs: number[] };

/**
 * Which rows of a window to draw. "all" is a player's story and the Conversa; the GM has "story",
 * where whispers between players become compact lines, and "whispers", with the whispers alone.
 * All three arrange what the server already sent to this seat.
 */
export type RowsView = { view: "all" } | { view: "story"; viewer: Viewer } | { view: "whispers" };

/**
 * Rows of one session's window, oldest first (Phase 2 D-13: one chat per session). When nothing
 * comes before the window the first row is the session's start line; its time comes from the
 * chapter, and `chapter.opened` never becomes a row. A day row goes before the first event and
 * wherever the device's local calendar day changes. Every author is the seat's current display
 * name (D-07), "Alguém" when the seat is gone; inactive seats still name their old messages.
 * The Conversa uses the same rows with `chapter` null: it has no session lines (D-08).
 * `now` is passed in so "Hoje"/"Ontem" are testable.
 *
 * In "story" consecutive overheard whispers among the same people, whoever wrote, share one row;
 * any other row between them, a day divider too, starts another. "whispers" keeps the session's
 * start line and only the whispers, with their days.
 */
export function buildFeedRows(
	page: Pick<FeedPage, "events" | "hasMoreBefore">,
	chapter: Pick<Chapter, "number" | "openedAt"> | null,
	seats: readonly Seat[],
	now: number,
	options: RowsView = { view: "all" },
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
	const nameOf = (id: string) => names.get(id) ?? strings.feed.unknownAuthor;
	let currentDay: string | null = null;
	/** The last compact line and who is in it. */
	let group: { row: Extract<FeedRow, { kind: "whisperGroup" }>; people: string } | null = null;
	for (const event of applyEdits(page.events)) {
		if (event.type === "chapter.opened") continue;
		const { audience } = event;
		if (options.view === "whispers" && audience.kind !== "whisper") continue;
		const day = new Date(event.createdAt).toDateString();
		if (day !== currentDay) {
			currentDay = day;
			rows.push({ kind: "day", key: `day-${day}`, label: dayLabel(event.createdAt, now) });
		}
		if (
			options.view === "story" &&
			audience.kind === "whisper" &&
			isOverheard(event, options.viewer)
		) {
			const ids = [...new Set([event.seatId, ...audience.to])].sort();
			const people = ids.join(" ");
			if (group && group.row === rows[rows.length - 1] && group.people === people) {
				group.row.seqs.push(event.seq);
				group.row.count += 1;
				group.row.key = `whispers-${event.seq}`;
				continue;
			}
			const row = {
				kind: "whisperGroup" as const,
				key: `whispers-${event.seq}`,
				names: ids.map(nameOf).sort((a, b) => a.localeCompare(b, "pt-BR")),
				count: 1,
				seqs: [event.seq],
			};
			group = { row, people };
			rows.push(row);
			continue;
		}
		rows.push({
			kind: "event",
			key: `event-${event.seq}`,
			event,
			authorName: nameOf(event.seatId),
		});
	}
	return rows;
}

/** What a row shows of a message. */
type DrawnMessage = { event: CurrentEvent; authorName: string };

/**
 * Whether two readings of a message draw the same: buildFeedRows makes its events anew every time.
 * What was written never changes, so an edited message says something else only with another edit.
 */
export function sameMessage(a: DrawnMessage, b: DrawnMessage): boolean {
	if (a.authorName !== b.authorName) return false;
	const keys = Object.keys(a.event) as (keyof CurrentEvent)[];
	return keys.every(
		(key) => a.event[key] === b.event[key] || (key === "blocks" && a.event.latestEditSeq !== null),
	);
}

/**
 * UI-SPEC "Contador na aba": the whispers between players, among the loaded messages, that are
 * neither up to `through` nor one of the `seqs` already seen. The edit of a whisper is not
 * another one, so it is never news here.
 */
export function countUnseenWhispers(
	events: readonly TableEvent[],
	viewer: Viewer,
	seen: { through: number; seqs: readonly number[] },
): number {
	return events.filter(
		(event) =>
			!isEdit(event) &&
			event.seq > seen.through &&
			!seen.seqs.includes(event.seq) &&
			isOverheard(event, viewer),
	).length;
}

/** True once somebody wrote in the session (otherwise its empty state shows). */
export function hasStoryMessages(story: Pick<FeedPage, "events" | "hasMoreBefore">): boolean {
	return story.hasMoreBefore || story.events.some((event) => event.type === "message");
}

/** True once somebody wrote in the Conversa (the table's own lines do not count). */
export function hasConversationMessages(
	conversation: Pick<FeedPage, "events" | "hasMoreBefore">,
): boolean {
	return (
		conversation.hasMoreBefore || conversation.events.some((event) => event.type === "message")
	);
}

/** The author of a row (null for any other row): own rows always scroll to the end. */
export function rowAuthor(row: FeedRow): string | null {
	return row.kind === "event" ? row.event.seatId : null;
}
