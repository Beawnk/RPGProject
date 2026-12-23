import {
	currentChapter,
	type CatchUpPage,
	type Chapter,
	type ChapterList,
	type CurrentEvent,
	type FeedPage,
	type Seat,
	type SeatList,
	type Snapshot,
	type TableEvent,
} from "@rpg/core";

/**
 * Test data with the shapes of the wire (seat, event, chapter, snapshot). Tests build their
 * literals here, so a shape change is made in one place.
 */

export function makeSeat(overrides: Partial<Seat> = {}): Seat {
	return {
		id: "gm",
		role: "gm",
		kind: "human",
		displayName: "Bea",
		joinedAt: 1,
		status: "active",
		...overrides,
	};
}

export function makeEvent(overrides: Partial<TableEvent> = {}): TableEvent {
	return {
		seq: 1,
		type: "narration",
		seatId: "gm",
		body: "",
		createdAt: 1,
		chapterNumber: 1,
		audience: { kind: "table" },
		targetSeq: null,
		...overrides,
	};
}

/** An event as the rows draw it: never edited, unless told otherwise (then by seq 1000). */
export function makeCurrentEvent(overrides: Partial<CurrentEvent> = {}): CurrentEvent {
	const latestEditSeq = overrides.editedAt == null ? null : 1000;
	return { ...makeEvent(overrides), editedAt: null, latestEditSeq, ...overrides };
}

/** The edit `seq` of a message: its new text, with the same author, audience and chapter. */
export function makeEdit(
	seq: number,
	original: TableEvent,
	body: string,
	createdAt = original.createdAt + seq,
): TableEvent {
	return { ...original, seq, type: "message.edited", body, createdAt, targetSeq: original.seq };
}

export function makeChapter(overrides: Partial<Chapter> = {}): Chapter {
	return { number: 1, title: null, openedAt: 1, closedAt: null, ...overrides };
}

export function makeChapterList(
	items: Chapter[] = [makeChapter()],
	revision = items.length,
): ChapterList {
	return { revision, items };
}

export function makeSeatList(items: Seat[] = [makeSeat()], revision = 1): SeatList {
	return { revision, items };
}

/** A window that holds everything there is (no more before or after) unless told otherwise. */
export function makePage(events: TableEvent[] = [], overrides: Partial<FeedPage> = {}): FeedPage {
	return {
		events,
		hasMoreBefore: false,
		hasMoreAfter: false,
		beforeCursor: events[0]?.seq ?? null,
		afterCursor: events.at(-1)?.seq ?? null,
		...overrides,
	};
}

/** A catch-up answer: the last page (scannedThrough = headSeq = its last event) unless told otherwise. */
export function makeCatchUpPage(overrides: Partial<CatchUpPage> = {}): CatchUpPage {
	const headSeq = overrides.headSeq ?? overrides.events?.at(-1)?.seq ?? 0;
	return {
		events: [],
		scannedThrough: headSeq,
		headSeq,
		mySeatId: "gm",
		seats: makeSeatList(),
		chapters: makeChapterList(),
		conversationCursor: 0,
		conversationUnread: 0,
		...overrides,
	};
}

/**
 * A snapshot as the room builds it from a whole log: `events` with a chapter go to the story
 * window when it is the current chapter, events with none go to the Conversa window, and headSeq
 * is the last seq. Any field can be overridden.
 */
export function makeSnapshot({
	events = [],
	...overrides
}: Partial<Snapshot> & { events?: TableEvent[] } = {}): Snapshot {
	const chapters = overrides.chapters ?? makeChapterList();
	const chapterNumber = currentChapter(chapters.items)?.number ?? null;
	return {
		table: { id: "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e", name: "A Sala Escura", createdAt: 1 },
		mySeatId: "gm",
		seats: makeSeatList(),
		chapters,
		headSeq: Math.max(0, ...events.map((event) => event.seq)),
		story:
			chapterNumber === null
				? null
				: {
						chapterNumber,
						page: makePage(
							events.filter(
								(event) => event.chapterNumber === chapterNumber && event.type !== "chapter.opened",
							),
						),
					},
		conversation: makePage(events.filter((event) => event.chapterNumber === null)),
		conversationCursor: 0,
		conversationUnread: 0,
		...overrides,
	};
}
