import { channelOf, type CurrentEvent } from "@rpg/core";
import { formatDayMonthTime } from "@/lib/format";
import { strings } from "@/strings";
import { MessageItem } from "./MessageItem";
import { SystemLine } from "./SystemLine";

/**
 * One feed row. `authorName` is the seat's current display name, resolved by buildFeedRows
 * (D-07, D-16), so a rename shows on every past message too. What does not belong to the story
 * draws nothing: the table's own lines and what is written in the Conversa live there (FEED-03, Phase 2 D-34),
 * `chapter.opened` is the session's start line and an edit is part of its message (buildFeedRows).
 */
export function FeedItem({ event, authorName }: { event: CurrentEvent; authorName: string }) {
	switch (event.type) {
		case "table.created":
		case "member.joined":
		case "seat.recovered":
		case "chapter.opened":
		case "message.edited":
			return null;
		case "chapter.closed":
			return (
				<SystemLine
					kind="chapterClosed"
					text={strings.feed.chapterClosed(
						event.chapterNumber ?? 0,
						formatDayMonthTime(event.createdAt),
					)}
				/>
			);
		case "chapter.reopened":
			return (
				<SystemLine
					kind="chapterReopened"
					name={authorName}
					text={strings.feed.chapterReopened(formatDayMonthTime(event.createdAt))}
				/>
			);
		case "message":
			return channelOf(event) === "story" ? (
				<MessageItem event={event} authorName={authorName} />
			) : null;
	}
}
