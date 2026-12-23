import type { CurrentEvent } from "@rpg/core";
import { cn } from "cn";
import { EditBox } from "./EditBox";
import { useEditingOf } from "./editing";

/**
 * The text of a message, or the box to edit it in its place (UI-SPEC "Edição no lugar"). A React
 * text node, never HTML (D-10), line breaks kept, and `wrap-anywhere` so a long word or URL wraps
 * inside the column.
 */
export function MessageText({ event, className }: { event: CurrentEvent; className?: string }) {
	const editing = useEditingOf(event.seq);
	if (editing) {
		return <EditBox editing={editing} channel={event.type === "ooc" ? "conversation" : "story"} />;
	}
	return (
		<p className={cn("whitespace-pre-wrap wrap-anywhere text-foreground", className)}>
			{event.body}
		</p>
	);
}
