import { z } from "./zod";
import { clientCmdIdSchema } from "./commands";
import { MAX_CHAPTER_TITLE_CHARS } from "./limits";
import { countChars, normalizeName } from "./text";

/**
 * FEED-06: one chapter ("Sessão {number}") of a table. Keyed by its number inside the table
 * (Phase 2 D-30): no global id and nothing that presumes the table is the top level. At most one
 * chapter has `closedAt` null (Phase 2 D-16).
 */
export const chapterSchema = z.object({
	number: z.number().int().positive(),
	title: z.string().nullable(),
	openedAt: z.number().int(),
	closedAt: z.number().int().nullable(),
});

/**
 * Phase 2 D-14: the optional title, normalized like a name and at most MAX_CHAPTER_TITLE_CHARS
 * code points. Empty (or blank) is stored as no title (null). Accepts null too, so the room can
 * re-check what the route already parsed.
 */
export const chapterTitleSchema = z
	.string()
	.nullable()
	.transform((title) => (title === null ? "" : normalizeName(title)))
	.refine((title) => countChars(title) <= MAX_CHAPTER_TITLE_CHARS)
	.transform((title) => (title === "" ? null : title));

/** Body of POST /api/tables/:tableId/chapters. No title means null; any other field is refused. */
export const openChapterSchema = z
	.object({
		title: chapterTitleSchema.optional().transform((title) => title ?? null),
		clientCmdId: clientCmdIdSchema,
	})
	.strict();

/** Body of PATCH /api/tables/:tableId/chapters/:number (Phase 2 D-35): the title, "" for none. */
export const renameChapterSchema = z.object({ title: chapterTitleSchema }).strict();

/** A chapter number written in a path (`/chapters/3/close`): plain digits, from 1 up. */
export const chapterNumberSchema = z
	.string()
	.regex(/^[1-9]\d*$/)
	.transform(Number)
	.refine((number) => Number.isSafeInteger(number));

/**
 * The chapter list as the room sends it everywhere (snapshot, `chapters` push, command answers).
 * `revision` is read together with the rows and bumped in the same transaction as every change,
 * so a client orders two lists with isNewerRevision (a title change creates no event).
 */
export const chapterListSchema = z.object({
	revision: z.number().int().nonnegative(),
	items: chapterSchema.array(),
});

export const chaptersResultSchema = z.object({ chapters: chapterListSchema });
/** 201 answer of POST /chapters: the chapter number opened (the same one on a retry). */
export const openedChapterSchema = z.object({
	number: z.number().int().positive(),
	chapters: chapterListSchema,
});

export type Chapter = z.infer<typeof chapterSchema>;
export type ChapterList = z.infer<typeof chapterListSchema>;
export type OpenChapterInput = z.infer<typeof openChapterSchema>;
export type OpenedChapter = z.infer<typeof openedChapterSchema>;

/** The open chapter, or null when every chapter is closed (or there is none). */
export function openChapterOf(items: readonly Chapter[]): Chapter | null {
	return items.find((chapter) => chapter.closedAt === null) ?? null;
}

/** The chapter a table "is on": the open one, else the highest number, else null (Phase 2 D-13). */
export function currentChapter(items: readonly Chapter[]): Chapter | null {
	const open = openChapterOf(items);
	if (open) return open;
	let highest: Chapter | null = null;
	for (const chapter of items) {
		if (!highest || chapter.number > highest.number) highest = chapter;
	}
	return highest;
}

/** FEED-06: the first chapter is 1 and the numbers grow by exactly 1, with no gap. */
export function nextChapterNumber(items: readonly Chapter[]): number {
	let highest = 0;
	for (const chapter of items) highest = Math.max(highest, chapter.number);
	return highest + 1;
}

/**
 * Phase 2 D-16: only the last chapter can be reopened, and only while no chapter is open. So a
 * chapter is never written again once the story went on in another one.
 */
export function canReopen(items: readonly Chapter[], number: number): boolean {
	return openChapterOf(items) === null && currentChapter(items)?.number === number;
}

/**
 * Phase 2 D-13, UI-SPEC "Qual sessão aparece": when the list changes from `before` to `after`, a
 * person who was on the current chapter (or on none) follows to the new current one; a person
 * reading an older chapter stays where they are.
 */
export function chapterToShow(
	viewed: number | null,
	before: readonly Chapter[],
	after: readonly Chapter[],
): number | null {
	const wasCurrent = currentChapter(before)?.number ?? null;
	if (viewed === null || viewed === wasCurrent) return currentChapter(after)?.number ?? null;
	return viewed;
}
