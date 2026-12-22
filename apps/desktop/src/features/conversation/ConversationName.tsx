import { strings } from "@/strings";

/**
 * "Conversa (OOC)" as the tab and the header button draw it: the hint is lighter, for who already
 * knows the term. Whoever uses it also sets `strings.conversation.name` as the accessible name.
 */
export function ConversationName() {
	return (
		<>
			{strings.conversation.label}{" "}
			<span className="font-normal text-muted-foreground">{strings.conversation.hint}</span>
		</>
	);
}
