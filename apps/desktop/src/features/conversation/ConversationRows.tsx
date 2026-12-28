import { memo } from "react";
import type { CurrentEvent } from "@rpg/core";
import { DayDivider } from "@/features/feed/DayDivider";
import { sameMessage, type FeedRow } from "@/features/feed/rows";
import { ROW_ATTRIBUTE } from "@/features/feed/useFeedPaging";
import { ConversationItem } from "./ConversationItem";

const ConversationMessage = memo(function ConversationMessage({
	event,
	authorName,
}: {
	event: CurrentEvent;
	authorName: string;
}) {
	return (
		<div {...{ [ROW_ATTRIBUTE]: `event-${event.seq}` }}>
			<ConversationItem event={event} authorName={authorName} />
		</div>
	);
}, sameMessage);

/**
 * The rows of the Conversa, apart from the list that scrolls them, for the same reason as those of
 * the story (FeedRows): drawn only when `rows` changes, and then only the messages that changed.
 */
export const ConversationRows = memo(function ConversationRows({
	rows,
}: {
	rows: readonly FeedRow[];
}) {
	return rows.map((row) =>
		row.kind === "day" ? (
			<DayDivider key={row.key} label={row.label} />
		) : row.kind === "event" ? (
			<ConversationMessage key={row.key} event={row.event} authorName={row.authorName} />
		) : null,
	);
});
