import { strings } from "@/strings";

/**
 * "Conversa (OOC)" as the tab and the header button draw it: the hint is lighter, for who already
 * knows the term, except on the active tab, whose pill needs the full color (contrast). Whoever
 * uses it also sets the accessible name (`strings.conversation`).
 */
export function ConversationName() {
	return (
		<>
			{strings.conversation.label}{" "}
			<span className="font-normal text-muted-foreground in-data-[state=active]:text-foreground">
				{strings.conversation.hint}
			</span>
		</>
	);
}
