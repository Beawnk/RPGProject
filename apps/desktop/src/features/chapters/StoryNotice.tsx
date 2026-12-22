import { BookPlus, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { strings } from "@/strings";
import { AskNextSession } from "./AskNextSession";
import type { StoryNoticeContent } from "./labels";
import { ReopenButton } from "./ReopenButton";

interface StoryNoticeProps {
	tableId: string;
	/** Text and buttons, chosen by `storyNotice` (labels.ts). */
	notice: StoryNoticeContent;
	/** Opens D4 (owned by the table screen). */
	onOpenChapter: () => void;
	/** Puts a session on screen (owned by the table screen, which moves the focus too). */
	onShowChapter: (number: number) => void;
}

/**
 * Phase 2 D-15: takes the composer's place in the story footer while nobody can write in the
 * session on screen.
 */
export function StoryNotice({ tableId, notice, onOpenChapter, onShowChapter }: StoryNoticeProps) {
	return (
		<div className="flex flex-col gap-4">
			<p className="flex items-start gap-2 text-sm text-muted-foreground">
				<Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
				<span>{notice.text}</span>
			</p>
			{notice.buttons.length > 0 && (
				<div className="flex flex-wrap items-end gap-2">
					{notice.buttons.map((button) => {
						switch (button.kind) {
							case "open":
								return (
									<Button key="open" onClick={onOpenChapter}>
										<BookPlus aria-hidden="true" />
										{strings.chapters.open(button.number)}
									</Button>
								);
							case "reopen":
								return (
									<ReopenButton
										key={`reopen-${button.number}`}
										tableId={tableId}
										number={button.number}
									/>
								);
							case "goTo":
								return (
									<Button key="goTo" variant="outline" onClick={() => onShowChapter(button.number)}>
										{strings.chapters.goTo(button.number)}
									</Button>
								);
							case "askNext":
								return (
									<AskNextSession
										key={`ask-${button.number}-${button.closedAt}`}
										tableId={tableId}
										number={button.number}
										closedAt={button.closedAt}
									/>
								);
						}
					})}
				</div>
			)}
		</div>
	);
}
