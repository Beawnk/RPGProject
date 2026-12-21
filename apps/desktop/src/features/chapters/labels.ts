import type { Chapter } from "@rpg/core";
import { strings } from "@/strings";

/** Phase 2 D-14: "Sessão 3", or "Sessão 3: O porão" when the GM gave it a title. */
export function chapterName(chapter: Pick<Chapter, "number" | "title">): string {
	return chapter.title === null
		? strings.chapters.name(chapter.number)
		: strings.chapters.nameWithTitle(chapter.number, chapter.title);
}
