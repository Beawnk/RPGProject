import {
	canReopen,
	currentChapter,
	nextChapterNumber,
	openChapterOf,
	type Chapter,
	type Role,
} from "@rpg/core";
import type { ChapterClosing } from "@/store/composerSlice";
import type { TableState } from "@/store/tableSlice";
import { strings } from "@/strings";

/** Phase 2 D-14: "Sessão 3", or "Sessão 3: O porão" when the GM gave it a title. */
export function chapterName(chapter: Pick<Chapter, "number" | "title">): string {
	return chapter.title === null
		? strings.chapters.name(chapter.number)
		: strings.chapters.nameWithTitle(chapter.number, chapter.title);
}

/**
 * What the rail and its list can show. The sessions arrive with the opening of the table, so they
 * load, and fail, together with it.
 */
export function chapterListState({
	status,
	feed,
}: Pick<TableState, "status" | "feed">): "loading" | "error" | "ready" {
	if (status === "error") return "error";
	return feed.conversation === null ? "loading" : "ready";
}

export type StoryNoticeButton =
	/** "Abrir Sessão {number}" (D4) and "Reabrir Sessão {number}": the GM's. */
	| { kind: "open"; number: number }
	| { kind: "reopen"; number: number }
	/** "Ir para a Sessão {number}", the open one: everybody's. */
	| { kind: "goTo"; number: number }
	/** "Pedir a próxima sessão", about this closing: a player's. */
	| ({ kind: "askNext" } & ChapterClosing);

export type StoryNoticeContent = { text: string; buttons: StoryNoticeButton[] };

/**
 * What the story footer says while nobody can write in the story (Phase 2 D-15, UI-SPEC
 * "Compositor da história fora de uma sessão aberta"), or null when the composer shows instead.
 * With no session yet the GM's button is in the feed's empty state. "Abrir" and "Reabrir" come
 * only with the last closed session (Phase 2 D-16). A player's request is always about the last
 * closing, whatever session is on screen, so one closing is never asked about twice.
 */
export function storyNotice({
	chapters,
	viewedChapter,
	role,
}: {
	chapters: readonly Chapter[];
	viewedChapter: number | null;
	role: Role;
}): StoryNoticeContent | null {
	const s = strings.storyNotice;
	const open = openChapterOf(chapters);
	const last = currentChapter(chapters);
	const viewed = chapters.find((chapter) => chapter.number === viewedChapter) ?? last;
	if (open) {
		return viewed === null || viewed.number === open.number
			? null
			: { text: s.readingOld(viewed.number), buttons: [{ kind: "goTo", number: open.number }] };
	}
	if (!viewed || !last || last.closedAt === null) {
		return { text: role === "gm" ? s.noChapterGm : s.noChapterPlayer, buttons: [] };
	}

	const { number } = viewed;
	if (role === "player") {
		return {
			text: s.closedPlayer(number),
			buttons: [{ kind: "askNext", number: last.number, closedAt: last.closedAt }],
		};
	}
	return {
		text: s.closedGm(number),
		buttons: canReopen(chapters, number)
			? [
					{ kind: "open", number: nextChapterNumber(chapters) },
					{ kind: "reopen", number },
				]
			: [],
	};
}
