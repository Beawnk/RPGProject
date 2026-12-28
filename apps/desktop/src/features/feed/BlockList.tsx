import { isTextBlock, type Block, type Channel, type TextBlockType } from "@rpg/core";
import { cn } from "cn";

/** The text size of each list: 16px in the story, 14px in the Conversa. */
const SIZE: Record<Channel, string> = { story: "text-base", conversation: "text-sm" };

/** Told apart by shape, not only by color: a dotted rule for the action, a balloon for the speech. */
const LOOK: Record<TextBlockType, string> = {
	narration: "font-narration",
	action: "border-l-2 border-dotted border-feed-action pl-2 italic",
	// Curly quotes come from CSS and are never part of the stored text (UI-SPEC).
	speech:
		"w-fit max-w-full rounded-(--radius-bubble) bg-bubble px-4 py-2 shadow-(--shadow-bubble) before:content-['“'] after:content-['”']",
	ooc: "",
};

/**
 * The blocks of a message, in order, each drawn by its own type (FEED-10, Phase 2.1 D-06): in the
 * feed, in the Conversa and in the versions of a message. Always React text nodes, never HTML
 * (D-10), line breaks kept, and `wrap-anywhere` so a long word or URL wraps inside the column. The
 * parent is the column that places them.
 */
export function BlockList({ blocks, size }: { blocks: readonly Block[]; size: Channel }) {
	return blocks.map((block, index) =>
		isTextBlock(block) ? (
			<p
				// The order and the number of blocks never change once sent (D-05).
				key={index}
				className={cn(
					"whitespace-pre-wrap wrap-anywhere text-foreground",
					SIZE[size],
					LOOK[block.type],
				)}
			>
				{block.text}
			</p>
		) : null,
	);
}
