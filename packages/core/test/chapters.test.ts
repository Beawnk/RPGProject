import { describe, expect, it } from "vitest";
import {
	MAX_CHAPTER_TITLE_CHARS,
	canReopen,
	chapterListSchema,
	chapterNumberSchema,
	chapterTitleSchema,
	chapterToShow,
	currentChapter,
	isNewerRevision,
	nextChapterNumber,
	openChapterOf,
	openChapterSchema,
	renameChapterSchema,
	type Chapter,
} from "../src/index";

const chapter = (number: number, closedAt: number | null = 2000, title: string | null = null) =>
	({ number, title, openedAt: 1000 + number, closedAt }) satisfies Chapter;

describe("chapterTitleSchema (Phase 2 D-14)", () => {
	it("stores an empty or blank title as no title", () => {
		expect(chapterTitleSchema.parse("")).toBeNull();
		expect(chapterTitleSchema.parse("   ")).toBeNull();
		expect(chapterTitleSchema.parse(null)).toBeNull();
	});

	it("accepts 60 characters and refuses 61", () => {
		expect(MAX_CHAPTER_TITLE_CHARS).toBe(60);
		expect(chapterTitleSchema.parse("a".repeat(60))).toBe("a".repeat(60));
		expect(chapterTitleSchema.safeParse("a".repeat(61)).success).toBe(false);
	});

	it("counts code points, so 60 emoji still fit", () => {
		expect(chapterTitleSchema.safeParse("🐉".repeat(60)).success).toBe(true);
	});

	it("normalizes like a name: control characters out, spaces collapsed", () => {
		expect(chapterTitleSchema.parse("  O\u0007   porão ")).toBe("O porão");
	});
});

describe("openChapterSchema", () => {
	it("takes a title and a clientCmdId; no title means null", () => {
		const parsed = openChapterSchema.parse({ clientCmdId: "abcdefghijklmnop" });
		expect(parsed).toEqual({ title: null, clientCmdId: "abcdefghijklmnop" });
		expect(
			openChapterSchema.parse({ title: "O porão", clientCmdId: "abcdefghijklmnop" }).title,
		).toBe("O porão");
	});

	it("parses its own output again (the room re-checks what the route parsed)", () => {
		const once = openChapterSchema.parse({ title: "", clientCmdId: "abcdefghijklmnop" });
		expect(openChapterSchema.parse(once)).toEqual(once);
	});

	it("refuses any other field", () => {
		expect(
			openChapterSchema.safeParse({ title: "x", clientCmdId: "abcdefghijklmnop", number: 3 })
				.success,
		).toBe(false);
	});
});

describe("renameChapterSchema (Phase 2 D-35)", () => {
	it("takes the same titles as an opening; empty means no title", () => {
		expect(renameChapterSchema.parse({ title: "  O   porão " })).toEqual({ title: "O porão" });
		expect(renameChapterSchema.parse({ title: "" })).toEqual({ title: null });
		expect(renameChapterSchema.safeParse({ title: "a".repeat(60) }).success).toBe(true);
		expect(renameChapterSchema.safeParse({ title: "a".repeat(61) }).success).toBe(false);
	});

	it("parses its own output again (the room re-checks what the route parsed)", () => {
		expect(renameChapterSchema.parse({ title: null })).toEqual({ title: null });
	});

	it("needs the title and refuses any other field", () => {
		expect(renameChapterSchema.safeParse({}).success).toBe(false);
		expect(renameChapterSchema.safeParse({ title: "x", number: 2 }).success).toBe(false);
	});
});

describe("chapterListSchema", () => {
	it("carries a non-negative integer revision", () => {
		expect(chapterListSchema.safeParse({ revision: 0, items: [chapter(1)] }).success).toBe(true);
		expect(chapterListSchema.safeParse({ revision: -1, items: [] }).success).toBe(false);
		expect(chapterListSchema.safeParse({ revision: 1.5, items: [] }).success).toBe(false);
	});
});

describe("chapter lifecycle (FEED-06, Phase 2 D-15, D-16)", () => {
	it("starts at 1 and grows by exactly 1", () => {
		expect(nextChapterNumber([])).toBe(1);
		expect(nextChapterNumber([chapter(1), chapter(2)])).toBe(3);
		expect(nextChapterNumber([chapter(2), chapter(1)])).toBe(3);
	});

	it("finds the open chapter, or none", () => {
		expect(openChapterOf([])).toBeNull();
		expect(openChapterOf([chapter(1)])).toBeNull();
		expect(openChapterOf([chapter(1), chapter(2, null)])?.number).toBe(2);
	});

	it("takes the open chapter as current, else the highest number, else none", () => {
		expect(currentChapter([])).toBeNull();
		expect(currentChapter([chapter(1), chapter(2)])?.number).toBe(2);
		expect(currentChapter([chapter(1), chapter(2, null)])?.number).toBe(2);
	});

	it("never mutates its input", () => {
		const items = [chapter(2), chapter(1)];
		const copy = items.map((item) => ({ ...item }));
		nextChapterNumber(items);
		currentChapter(items);
		openChapterOf(items);
		expect(items).toEqual(copy);
	});
});

describe("canReopen (Phase 2 D-16)", () => {
	it("is false when the table has no chapter", () => {
		expect(canReopen([], 1)).toBe(false);
	});

	it("is false for the open chapter, and for a closed one while another is open", () => {
		const items = [chapter(1), chapter(2, null)];
		expect(canReopen(items, 2)).toBe(false);
		expect(canReopen(items, 1)).toBe(false);
	});

	it("is true for the last closed chapter, whatever the order of the list", () => {
		expect(canReopen([chapter(1)], 1)).toBe(true);
		expect(canReopen([chapter(2), chapter(1)], 2)).toBe(true);
	});

	it("is false for the one before the last and for a number that does not exist", () => {
		const items = [chapter(1), chapter(2)];
		expect(canReopen(items, 1)).toBe(false);
		expect(canReopen(items, 3)).toBe(false);
	});
});

describe("chapterNumberSchema (the :number of a chapter path)", () => {
	it("reads the digits as a number", () => {
		expect(chapterNumberSchema.parse("1")).toBe(1);
		expect(chapterNumberSchema.parse("12")).toBe(12);
	});

	it.each(["0", "", "-1", "1.5", "1e3", "01", " 1", "abc", "9007199254740992"])(
		"refuses %j",
		(value) => {
			expect(chapterNumberSchema.safeParse(value).success).toBe(false);
		},
	);
});

describe("chapterToShow (Phase 2 D-13: who follows a new session)", () => {
	const before = [chapter(1), chapter(2, null)];
	const after = [chapter(1), chapter(2), chapter(3, null)];

	it("moves a person who was on the current chapter to the new current one", () => {
		expect(chapterToShow(2, before, after)).toBe(3);
	});

	it("keeps a person who was reading an older chapter where they are", () => {
		expect(chapterToShow(1, before, after)).toBe(1);
	});

	it("moves a person who was on no chapter to the current one", () => {
		expect(chapterToShow(null, [], [chapter(1, null)])).toBe(1);
	});

	it("keeps no chapter when there is still none", () => {
		expect(chapterToShow(null, [], [])).toBeNull();
	});
});

describe("isNewerRevision (Phase 2 D-35 groundwork)", () => {
	it("takes any list when nothing is held", () => {
		expect(isNewerRevision(null, 0)).toBe(true);
	});

	it("refuses a lower revision", () => {
		expect(isNewerRevision(3, 2)).toBe(false);
	});

	it("refuses an equal revision (it carries the same list)", () => {
		expect(isNewerRevision(3, 3)).toBe(false);
	});

	it("takes a higher revision", () => {
		expect(isNewerRevision(3, 4)).toBe(true);
	});
});
