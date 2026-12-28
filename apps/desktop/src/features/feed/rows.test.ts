import type { Seat, TableEvent } from "@rpg/core";
import { describe, expect, it } from "vitest";
import {
	buildFeedRows,
	countUnseenWhispers,
	hasConversationMessages,
	hasStoryMessages,
	rowAuthor,
	sameMessage,
	type FeedRow,
} from "./rows";
import { isNearBottom } from "./scroll";
import {
	makeChapter,
	makeEdit,
	makeEvent,
	makePage,
	makeSeat,
	textOf,
	type EventInput,
} from "@/test/fixtures";

// Local date parts, so the expectations hold in any device time zone.
const at = (y: number, m: number, d: number, h = 0, min = 0) =>
	new Date(y, m - 1, d, h, min).getTime();

const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "p1", role: "player", displayName: "Ana", joinedAt: 2 }),
];

function event(
	seq: number,
	type: EventInput["type"],
	seatId: string,
	createdAt: number,
	chapterNumber = 1,
) {
	return makeEvent({
		seq,
		type,
		seatId,
		body: type === "narration" ? "A porta range." : "",
		createdAt,
		chapterNumber,
	});
}

/** A compact view of the rows: day labels, "start N", or the event seq. */
const view = (rows: FeedRow[]) =>
	rows.map((row) =>
		row.kind === "day"
			? row.label
			: row.kind === "chapterStart"
				? `start ${row.number}`
				: row.kind === "whisperGroup"
					? `${row.names.join("+")} x${row.count} [${row.seqs.join(",")}]`
					: row.event.seq,
	);

describe("buildFeedRows (day dividers, D-07)", () => {
	const chapter = makeChapter({ number: 1, openedAt: at(2026, 12, 15, 21, 0) });
	const events: TableEvent[] = [
		event(2, "narration", "gm", at(2026, 12, 15, 23, 59)),
		event(3, "action", "p1", at(2026, 12, 16, 0, 1)),
	];

	it("starts with the session line, then a day row before the first event and on each new day", () => {
		const rows = buildFeedRows(makePage(events), chapter, seats, at(2026, 12, 16, 10));
		expect(view(rows)).toEqual(["start 1", "Ontem", 2, "Hoje", 3]);
	});

	it("uses dates for older days, with the year when it is not the current year", () => {
		const rows = buildFeedRows(
			makePage([
				event(1, "narration", "gm", at(2025, 12, 10)),
				event(2, "narration", "gm", at(2026, 12, 12)),
			]),
			chapter,
			seats,
			at(2026, 12, 16),
		);
		const labels = rows.filter((row) => row.kind === "day").map((row) => row.label);
		expect(labels).toEqual(["10 de dezembro de 2025", "12 de dezembro"]);
	});

	it("names every author by the current display name, also for an inactive seat, 'Alguém' when gone", () => {
		const renamed = [
			{ ...seats[0]!, displayName: "Bea Mestra" },
			{ ...seats[1]!, status: "inactive" as const },
		];
		const rows = buildFeedRows(
			makePage([...events, event(4, "speech", "gone", at(2026, 12, 16, 1))]),
			chapter,
			renamed,
			at(2026, 12, 16, 10),
		);
		const names = rows.flatMap((row) => (row.kind === "event" ? [row.authorName] : []));
		expect(names).toEqual(["Bea Mestra", "Ana", "Alguém"]);
	});

	it("gives every row a unique key", () => {
		const rows = buildFeedRows(makePage(events), chapter, seats, at(2026, 12, 16, 10));
		expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
	});
});

describe("buildFeedRows (edits, FEED-05)", () => {
	const day = at(2026, 12, 15, 21);
	const chapter = makeChapter({ number: 1, openedAt: day });
	const first = event(2, "narration", "gm", day + 1);
	const last = event(3, "action", "p1", day + 2);
	/** An edit made two days later, after everything else. */
	const edit = makeEdit(9, first, "A porta bate.", at(2026, 12, 17));

	it("changes the text of its message, in its place, and adds no row and no day", () => {
		const before = buildFeedRows(makePage([first, last]), chapter, seats, day);
		const after = buildFeedRows(makePage([first, last, edit]), chapter, seats, day);
		expect(view(after)).toEqual(view(before));
		expect(after.map((row) => row.key)).toEqual(before.map((row) => row.key));
		const row = after.find((item) => item.kind === "event");
		expect(row?.event).toMatchObject({ seq: 2, editedAt: edit.createdAt });
		expect(row && textOf(row.event)).toBe("A porta bate.");
	});

	it("the last row and its author are those of the last message", () => {
		const rows = buildFeedRows(makePage([first, last, edit]), chapter, seats, day);
		expect(rows.at(-1)?.key).toBe("event-3");
		expect(rowAuthor(rows.at(-1)!)).toBe("p1");
	});

	it("an edit does not split a compact line of the GM's 'História'", () => {
		const table = [...seats, makeSeat({ id: "p2", role: "player", displayName: "Bia" })];
		const whisper = (seq: number) => ({
			...event(seq, "speech", "p1", day + seq),
			audience: { kind: "whisper" as const, to: ["p2"] },
		});
		const events = [whisper(2), makeEdit(3, whisper(2), "psiu"), whisper(4)];
		const rows = buildFeedRows(makePage(events), chapter, table, day, {
			view: "story",
			viewer: table[0]!,
		});
		expect(view(rows).at(-1)).toBe("Ana+Bia x2 [2,4]");
	});
});

describe("buildFeedRows (session lines, FEED-06)", () => {
	const day = at(2026, 12, 12, 20);
	const chapter = makeChapter({ number: 2, openedAt: day });

	it("draws the start line of an empty session, with the chapter's time", () => {
		expect(buildFeedRows(makePage(), chapter, seats, day)).toEqual([
			{ kind: "chapterStart", key: "chapter-2", number: 2, openedAt: day },
		]);
	});

	it("never turns chapter.opened into a row, and keeps the end line at its seq", () => {
		const page = makePage([
			event(4, "chapter.opened", "gm", day, 2),
			event(5, "speech", "p1", day + 1, 2),
			event(6, "chapter.closed", "gm", day + 2, 2),
		]);
		expect(view(buildFeedRows(page, chapter, seats, day))).toEqual(["start 2", "Hoje", 5, 6]);
	});

	it("keeps the earlier end line when the session is reopened, both by the GM (criterion 3)", () => {
		const page = makePage([
			event(5, "speech", "p1", day, 2),
			event(6, "chapter.closed", "gm", day + 1, 2),
			event(7, "chapter.reopened", "gm", day + 2, 2),
			event(8, "speech", "p1", day + 3, 2),
		]);
		const rows = buildFeedRows(page, chapter, seats, day);
		expect(view(rows)).toEqual(["start 2", "Hoje", 5, 6, 7, 8]);
		expect(rows[4]).toMatchObject({ event: { type: "chapter.reopened" }, authorName: "Bea" });
	});

	it("leaves the start line out while there are older messages to load", () => {
		const page = makePage([event(5, "speech", "p1", day, 2)], { hasMoreBefore: true });
		expect(view(buildFeedRows(page, chapter, seats, day))).toEqual(["Hoje", 5]);
	});

	it("gives the author of each row to the follow-scroll (null for a divider or start line)", () => {
		const page = makePage([event(5, "action", "p1", day, 2)]);
		expect(buildFeedRows(page, chapter, seats, day).map(rowAuthor)).toEqual([null, null, "p1"]);
	});
});

describe("buildFeedRows for the Conversa (Phase 2 D-08)", () => {
	it("has day rows and events, and no session line", () => {
		const day = at(2026, 12, 12, 20);
		const page = makePage([
			{ ...event(1, "table.created", "gm", day), chapterNumber: null },
			{ ...event(2, "ooc", "p1", day + 1), chapterNumber: null },
		]);
		expect(view(buildFeedRows(page, null, seats, day))).toEqual(["Hoje", 1, 2]);
		expect(buildFeedRows(makePage(), null, seats, day)).toEqual([]);
	});
});

describe("buildFeedRows for the GM's tabs (UI-SPEC Abas História | Sussurros)", () => {
	const day = at(2026, 12, 15, 21);
	const chapter = makeChapter({ number: 1, openedAt: day });
	const table: Seat[] = [
		makeSeat(),
		makeSeat({ id: "l", role: "player", displayName: "Lucas", joinedAt: 2 }),
		makeSeat({ id: "m", role: "player", displayName: "Marina", joinedAt: 3 }),
		makeSeat({ id: "b", role: "player", displayName: "Bia", joinedAt: 4 }),
	];
	const gm = table[0]!;
	const whisper = (seq: number, seatId: string, to: string[], createdAt = day + seq) => ({
		...event(seq, "speech", seatId, createdAt),
		audience: { kind: "whisper" as const, to },
	});
	const said = (seq: number, createdAt = day + seq) => event(seq, "narration", "gm", createdAt);
	/** The GM's "História" after the start line and the first day divider. */
	const story = (events: TableEvent[]) =>
		view(buildFeedRows(makePage(events), chapter, table, day, { view: "story", viewer: gm })).slice(
			2,
		);

	const events = [
		whisper(1, "l", ["m"]),
		whisper(2, "l", ["m"]),
		whisper(3, "m", ["l"]),
		whisper(4, "l", ["gm"]),
		whisper(5, "gm", ["b"]),
	];

	it("'story' joins whispers among the same people, whatever the direction, and keeps the GM's", () => {
		expect(story(events)).toEqual(["Lucas+Marina x3 [1,2,3]", 4, 5]);
	});

	it("starts another line after a narration, and after a day divider", () => {
		expect(story([whisper(1, "l", ["m"]), said(2), whisper(3, "l", ["m"])])).toEqual([
			"Lucas+Marina x1 [1]",
			2,
			"Lucas+Marina x1 [3]",
		]);
		const tomorrow = at(2026, 12, 16, 1);
		expect(story([whisper(1, "l", ["m"]), whisper(2, "l", ["m"], tomorrow)])).toEqual([
			"Lucas+Marina x1 [1]",
			expect.any(String),
			"Lucas+Marina x1 [2]",
		]);
	});

	it("starts another line when the set of people changes", () => {
		expect(
			story([whisper(1, "l", ["m"]), whisper(2, "l", ["b", "m"]), whisper(3, "l", ["m"])]),
		).toEqual(["Lucas+Marina x1 [1]", "Bia+Lucas+Marina x1 [2]", "Lucas+Marina x1 [3]"]);
	});

	it("names the line by the newest whisper, and carries none of the text", () => {
		const rows = buildFeedRows(makePage(events), chapter, table, day, {
			view: "story",
			viewer: gm,
		});
		const line = rows.find((row) => row.kind === "whisperGroup");
		expect(line?.key).toBe("whispers-3");
		expect(line && rowAuthor(line)).toBeNull();
		expect(line).not.toHaveProperty("event");
	});

	it("'whispers' has the start line and every whisper, the GM's too, with their days", () => {
		const page = makePage([
			said(1),
			whisper(2, "l", ["m"]),
			event(3, "chapter.closed", "gm", day + 3),
			whisper(4, "gm", ["b"], at(2026, 12, 16, 1)),
		]);
		const rows = buildFeedRows(page, chapter, table, at(2026, 12, 16, 10), { view: "whispers" });
		expect(view(rows)).toEqual(["start 1", "Ontem", 2, "Hoje", 4]);
	});

	it("'all' (the default) leaves every whisper in place", () => {
		expect(view(buildFeedRows(makePage(events), chapter, table, day))).toEqual([
			"start 1",
			"Hoje",
			1,
			2,
			3,
			4,
			5,
		]);
	});
});

describe("countUnseenWhispers (UI-SPEC Contador na aba)", () => {
	const gm = { id: "gm", role: "gm" as const };
	const whisper = (seq: number, seatId: string, to: string[]) => ({
		...event(seq, "speech", seatId, seq),
		audience: { kind: "whisper" as const, to },
	});
	const events = [
		event(1, "narration", "gm", 1),
		whisper(2, "p1", ["p2"]),
		whisper(3, "p1", ["gm"]),
		whisper(4, "gm", ["p1"]),
		whisper(5, "p2", ["p1"]),
		whisper(6, "p1", ["p2"]),
	];

	it("counts only the whispers between players, never the GM's own nor to the GM", () => {
		expect(countUnseenWhispers(events, gm, { through: 0, seqs: [] })).toBe(3);
	});

	it("leaves out everything up to 'through' and the seqs seen above it", () => {
		expect(countUnseenWhispers(events, gm, { through: 2, seqs: [6] })).toBe(1);
		expect(countUnseenWhispers(events, gm, { through: 6, seqs: [] })).toBe(0);
	});

	it("the edit of a whisper already seen is not a new one (FEED-05)", () => {
		const edited = [...events, makeEdit(7, events[1]!, "psiu")];
		expect(countUnseenWhispers(edited, gm, { through: 6, seqs: [] })).toBe(0);
	});

	it("is zero for a player", () => {
		expect(
			countUnseenWhispers(events, { id: "p3", role: "player" }, { through: 0, seqs: [] }),
		).toBe(0);
	});
});

describe("hasConversationMessages", () => {
	it("counts what people wrote, not the table's own lines", () => {
		const lines = [event(1, "table.created", "gm", 1), event(2, "member.joined", "p1", 2)];
		expect(hasConversationMessages(makePage(lines))).toBe(false);
		expect(hasConversationMessages(makePage([...lines, event(3, "ooc", "p1", 3)]))).toBe(true);
		expect(hasConversationMessages(makePage(lines, { hasMoreBefore: true }))).toBe(true);
	});
});

describe("hasStoryMessages", () => {
	it("is false for an empty window and for one with only session lines", () => {
		expect(hasStoryMessages(makePage())).toBe(false);
		expect(hasStoryMessages(makePage([event(1, "chapter.closed", "gm", 1)]))).toBe(false);
	});

	it.each(["narration", "action", "speech"] as const)("is true with a %s", (type) => {
		expect(hasStoryMessages(makePage([event(2, type, "p1", 2)]))).toBe(true);
	});

	it("is true when there are older messages to load", () => {
		expect(hasStoryMessages(makePage([], { hasMoreBefore: true }))).toBe(true);
	});
});

describe("isNearBottom (80px threshold)", () => {
	it("is true at 80px from the end and false at 81px", () => {
		// scrollHeight 1000, clientHeight 400: the end is scrollTop 600.
		expect(isNearBottom(600, 400, 1000)).toBe(true);
		expect(isNearBottom(520, 400, 1000)).toBe(true);
		expect(isNearBottom(519, 400, 1000)).toBe(false);
	});

	it("is true when the content is shorter than the column", () => {
		expect(isNearBottom(0, 400, 300)).toBe(true);
	});
});

describe("sameMessage (what is drawn again)", () => {
	const said = event(3, "narration", "gm", at(2026, 12, 28));
	const other = event(4, "narration", "gm", at(2026, 12, 28));
	/** Message 3 as buildFeedRows reads it out of these events, always a new object. */
	const read = (...events: TableEvent[]) => {
		const rows = buildFeedRows(makePage(events), null, seats, at(2026, 12, 28));
		const row = rows.find((one) => one.kind === "event" && one.event.seq === 3);
		if (row?.kind !== "event") throw new Error("no message 3");
		return row;
	};

	it("the same message read again, edited or not, is the same", () => {
		expect(read(said).event).not.toBe(read(said, other).event);
		expect(sameMessage(read(said), read(said, other))).toBe(true);
		const edit = makeEdit(5, said, "A porta bate.");
		expect(sameMessage(read(said, edit), read(said, other, edit))).toBe(true);
	});

	it("an edit, a newer edit or another name of the author is not", () => {
		const edit = makeEdit(5, said, "A porta bate.");
		const newer = makeEdit(6, said, "A porta bate de novo.");
		expect(sameMessage(read(said), read(said, edit))).toBe(false);
		expect(sameMessage(read(said, edit), read(said, newer))).toBe(false);
		expect(sameMessage(read(said), { ...read(said), authorName: "Bianca" })).toBe(false);
	});

	it("a copy read again from the server is drawn: its quote may say something else", () => {
		expect(sameMessage(read(said), read(structuredClone(said)))).toBe(false);
	});
});
