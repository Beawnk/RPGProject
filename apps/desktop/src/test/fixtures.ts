import type { Chapter, ChapterList, Seat, Snapshot, TableEvent } from "@rpg/core";

/**
 * Test data with the shapes of the wire (seat, event, chapter, snapshot). Tests build their
 * literals here, so a shape change (plan 02-02 and later) is made in one place.
 */

export function makeSeat(overrides: Partial<Seat> = {}): Seat {
	return {
		id: "gm",
		role: "gm",
		kind: "human",
		displayName: "Bea",
		joinedAt: 1,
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
		...overrides,
	};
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

export function makeSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
	return {
		table: { id: "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e", name: "A Sala Escura", createdAt: 1 },
		mySeatId: "gm",
		seats: [makeSeat()],
		events: [],
		chapters: makeChapterList(),
		...overrides,
	};
}
