import type { TableEvent } from "@rpg/core";
import { formatDayMonthTime } from "@/lib/format";
import { strings } from "@/strings";
import { MessageItem } from "./MessageItem";
import { SystemLine } from "./SystemLine";

/**
 * One feed row. `authorName` is the seat's current display name, resolved by buildFeedRows
 * (D-07, D-16), so a rename shows on every past message too. `chapter.opened` never reaches
 * here (buildFeedRows turns it into the session's start line).
 */
export function FeedItem({ event, authorName }: { event: TableEvent; authorName: string }) {
	switch (event.type) {
		case "table.created":
			return <SystemLine kind="created" text={strings.feed.created(authorName)} />;
		case "member.joined":
			return <SystemLine kind="joined" text={strings.feed.joined(authorName)} />;
		case "chapter.opened":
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
					text={strings.feed.chapterReopened(authorName, formatDayMonthTime(event.createdAt))}
				/>
			);
		case "narration":
		case "action":
		case "speech":
			return <MessageItem event={{ ...event, type: event.type }} authorName={authorName} />;
	}
}
