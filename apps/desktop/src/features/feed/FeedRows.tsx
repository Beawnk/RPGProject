import { cn } from "cn";
import { memo } from "react";
import type { CurrentEvent } from "@rpg/core";
import { formatDayMonthTime } from "@/lib/format";
import { strings } from "@/strings";
import { DayDivider } from "./DayDivider";
import { FeedItem } from "./FeedItem";
import { sameMessage, type FeedRow } from "./rows";
import { SystemLine } from "./SystemLine";
import { ROW_ATTRIBUTE } from "./useFeedPaging";
import { WhisperLine } from "./WhisperLine";

/** One message. `reached`: a jump goes to it, so it can take the focus; `lit`: and highlights it. */
const FeedMessage = memo(
	function FeedMessage({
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
		return (
			<div
				{...{ [ROW_ATTRIBUTE]: `event-${event.seq}` }}
				{...(reached && {
					tabIndex: -1,
					className: cn(
						"rounded-lg [&>article]:motion-safe:transition-colors [&>article]:motion-safe:duration-150",
						lit && "[&>article]:bg-accent",
					),
				})}
			>
				<FeedItem event={event} authorName={authorName} />
			</div>
		);
	},
	(before, after) =>
		before.reached === after.reached && before.lit === after.lit && sameMessage(before, after),
);

/**
 * The rows of the feed, apart from the list that scrolls them: with 150 messages, drawing them all
 * again because the reader left the end stopped the screen. So they are drawn only when `rows` or
 * the jump change (`onViewWhisper` has to be stable), and then only the messages that changed. There
 * is no element around them: they are the children of FeedList's column.
 */
export const FeedRows = memo(function FeedRows({
	rows,
	target,
	lit,
	onViewWhisper,
}: {
	rows: readonly FeedRow[];
	/** The message a jump goes to (useJumpToMessage), and whether it is highlighted now. */
	target: number | null;
	lit: boolean;
	onViewWhisper?: (seq: number) => void;
}) {
	return rows.map((row) => {
		switch (row.kind) {
			case "day":
				return <DayDivider key={row.key} label={row.label} />;
			case "chapterStart":
				return (
					<SystemLine
						key={row.key}
						kind="chapterStart"
						text={strings.feed.chapterStarted(row.number, formatDayMonthTime(row.openedAt))}
					/>
				);
			case "whisperGroup":
				// The React key follows the first whisper (a live one keeps the focus on "Ver");
				// the reading position follows the newest (see rows.ts).
				return (
					<div key={`whispers-from-${row.seqs[0]}`} {...{ [ROW_ATTRIBUTE]: row.key }}>
						<WhisperLine
							names={row.names}
							count={row.count}
							onView={() => onViewWhisper?.(row.seqs[0]!)}
						/>
					</div>
				);
			case "event":
				return (
					<FeedMessage
						key={row.key}
						event={row.event}
						authorName={row.authorName}
						reached={row.event.seq === target}
						lit={row.event.seq === target && lit}
					/>
				);
		}
	});
});
