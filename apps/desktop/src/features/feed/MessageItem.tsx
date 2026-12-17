import type { TableEvent } from "@rpg/core";
import { strings } from "@/strings";

const LABEL: Record<"narration" | "action" | "speech", string> = {
	narration: strings.feed.narration,
	action: strings.feed.action,
	speech: strings.feed.speech,
};

/**
 * A narration, action or speech in the feed (minimal; plan 01-07 applies the full UI-SPEC
 * anatomy). D-10: the text is a React text node, never HTML, with its line breaks kept.
 */
export function MessageItem({
	event,
	authorName,
}: {
	event: TableEvent & { type: "narration" | "action" | "speech" };
	authorName: string;
}) {
	return (
		<article className="flex flex-col gap-1 rounded-lg bg-card px-6 py-4">
			<p className="text-sm">
				<span className="font-semibold">{authorName}</span>
				<span className="text-muted-foreground"> · {LABEL[event.type]}</span>
			</p>
			<p className="break-words whitespace-pre-wrap">{event.body}</p>
		</article>
	);
}
