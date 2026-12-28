import { isTextBlock, type Block, type Channel, type TextBlockType } from "@rpg/core";
import { cn } from "cn";
import { Fragment } from "react";
import { strings } from "@/strings";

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

/** Said before a block, for who cannot see its shape. Only actions and speeches come in lists. */
const PREFIX: Partial<Record<TextBlockType, string>> = {
	action: strings.feed.actionPrefix,
	speech: strings.feed.speechPrefix,
};

/**
 * The blocks of a message, in order, each drawn by its own type (FEED-10, Phase 2.1 D-06): in the
 * feed, in the Conversa and in the versions of a message. Always React text nodes, never HTML
 * (D-10), line breaks kept, and `wrap-anywhere` so a long word or URL wraps inside the column. The
 * parent is the column that places one block; two or more stay apart in a column of their own, each
 * one said by name (`relative` keeps the sr-only text inside the feed's scroll container).
 */
export function BlockList({ blocks, size }: { blocks: readonly Block[]; size: Channel }) {
	const many = blocks.length > 1;
	const list = blocks.map((block, index) => {
		if (!isTextBlock(block)) return null;
		const text = (
			<p
				className={cn(
					"whitespace-pre-wrap wrap-anywhere text-foreground",
					SIZE[size],
					LOOK[block.type],
				)}
			>
				{block.text}
			</p>
		);
		return (
			// The order and the number of blocks never change once sent (D-05).
			<Fragment key={index}>
				{many ? (
					<div>
						<span className="sr-only">{PREFIX[block.type]}</span>
						{text}
					</div>
				) : (
					text
				)}
			</Fragment>
		);
	});
	return many ? <div className="relative flex flex-col gap-2">{list}</div> : list;
}
