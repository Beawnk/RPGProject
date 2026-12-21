import { currentChapter, type Chapter } from "@rpg/core";
import { BookPlus, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { strings } from "@/strings";

const s = strings.storyNotice;

interface StoryNoticeProps {
	role: "gm" | "player";
	/** The table's chapters; none of them is open while this notice shows. */
	chapters: readonly Chapter[];
	/** Opens D4 (owned by the table screen). */
	onOpenChapter: () => void;
}

/**
 * Phase 2 D-15: takes the composer's place in the story footer while no session is open, and
 * says why. With no session yet the GM's button lives in the feed's empty state; after a session
 * closed the GM gets "Abrir Sessão {n+1}" here. ("Reabrir Sessão {n}" and the player's "Pedir a
 * próxima sessão" join this component in plan 02-06.)
 */
export function StoryNotice({ role, chapters, onOpenChapter }: StoryNoticeProps) {
	const last = currentChapter(chapters);
	const text =
		last === null
			? role === "gm"
				? s.noChapterGm
				: s.noChapterPlayer
			: role === "gm"
				? s.closedGm(last.number)
				: s.closedPlayer(last.number);
	return (
		<div className="flex flex-col gap-4">
			<p className="flex items-start gap-2 text-sm text-muted-foreground">
				<Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
				<span>{text}</span>
			</p>
			{last !== null && role === "gm" && (
				<div className="flex flex-wrap gap-2">
					<Button onClick={onOpenChapter}>
						<BookPlus aria-hidden="true" />
						{strings.chapters.open(last.number + 1)}
					</Button>
				</div>
			)}
		</div>
	);
}
