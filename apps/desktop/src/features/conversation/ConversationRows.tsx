import { memo } from "react";
import type { CurrentEvent } from "@rpg/core";
import { DayDivider } from "@/features/feed/DayDivider";
import { TURN_ROW_ATTRIBUTE, TurnRowContext } from "@/features/feed/messageTurn";
import { sameMessage, type FeedRow } from "@/features/feed/rows";
import { ROW_ATTRIBUTE } from "@/features/feed/useFeedPaging";
import { reachedRow } from "@/features/feed/useMessageJump";
import { ConversationItem } from "./ConversationItem";

/** One row. `reached`: a jump goes to it, so it can take the focus; `lit`: and highlights it. */
const ConversationMessage = memo(
	function ConversationMessage({
		event,
		authorName,
		reached,
		lit,
	}: {
		event: CurrentEvent;
		authorName: string;
		reached: boolean;
		lit: boolean;
	}) {
		const key = `event-${event.seq}`;
		return (
			<div
				{...{ [ROW_ATTRIBUTE]: key, [TURN_ROW_ATTRIBUTE]: key }}
				{...(reached && reachedRow(lit))}
			>
				<TurnRowContext value={key}>
					<ConversationItem event={event} authorName={authorName} />
				</TurnRowContext>
			</div>
		);
	},
	(before, after) =>
		before.reached === after.reached && before.lit === after.lit && sameMessage(before, after),
);

/**
 * The rows of the Conversa, apart from the list that scrolls them, for the same reason as those of
 * the story (FeedRows): drawn only when `rows` or the jump change, and then only the messages that
 * changed.
 */
export const ConversationRows = memo(function ConversationRows({
	rows,
	target,
	lit,
}: {
	rows: readonly FeedRow[];
	/** The message a jump goes to (useMessageJump), and whether it is highlighted now. */
	target: number | null;
	lit: boolean;
}) {
	return rows.map((row) =>
		row.kind === "day" ? (
			<DayDivider key={row.key} label={row.label} />
		) : row.kind === "event" ? (
			<ConversationMessage
				key={row.key}
				event={row.event}
				authorName={row.authorName}
				reached={row.event.seq === target}
				lit={row.event.seq === target && lit}
			/>
		) : null,
	);
});
