import type { TableEvent } from "@rpg/core";
import { strings } from "@/strings";
import { MessageItem } from "./MessageItem";
import { SystemLine } from "./SystemLine";

/**
 * One feed row. `authorName` is the seat's current display name, resolved by buildFeedRows
 * (D-07, D-16), so a rename shows on every past message too.
 */
export function FeedItem({ event, authorName }: { event: TableEvent; authorName: string }) {
	switch (event.type) {
		case "table.created":
			return <SystemLine kind="created" text={strings.feed.created(authorName)} />;
		case "member.joined":
			return <SystemLine kind="joined" text={strings.feed.joined(authorName)} />;
		case "narration":
		case "action":
		case "speech":
			return <MessageItem event={{ ...event, type: event.type }} authorName={authorName} />;
	}
}
