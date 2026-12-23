import type { CurrentEvent } from "@rpg/core";
import { AuthorName, HeaderDot, MessageHeader } from "@/features/feed/MessageHeader";
import { MessageTime } from "@/features/feed/MessageTime";
import { SystemLine } from "@/features/feed/SystemLine";
import { WhisperFrame } from "@/features/whisper/WhisperFrame";
import { strings } from "@/strings";

/**
 * One row of the Conversa (FEED-03, UI-SPEC "Conversa"): quieter than the story on purpose, with
 * no avatar, type label or balloon and the text at 14/20. The table's own lines ("Ana entrou na
 * mesa.") live here and never in a session (Phase 2 D-34). A whisper is the same message inside
 * the dashed outline (D-03).
 */
export function ConversationItem({
	event,
	authorName,
}: {
	event: CurrentEvent;
	authorName: string;
}) {
	switch (event.type) {
		case "table.created":
			return <SystemLine kind="created" name={authorName} text={strings.feed.created} />;
		case "member.joined":
			return <SystemLine kind="joined" name={authorName} text={strings.feed.joined} />;
		case "ooc": {
			const message = (
				<>
					<MessageHeader>
						<AuthorName name={authorName} />
						<HeaderDot />
						<MessageTime createdAt={event.createdAt} />
					</MessageHeader>
					{/* D-10: a text node, never HTML. */}
					<p className="text-sm whitespace-pre-wrap wrap-anywhere text-foreground">{event.body}</p>
				</>
			);
			return event.audience.kind === "whisper" ? (
				<WhisperFrame event={event} className="p-2">
					{message}
				</WhisperFrame>
			) : (
				<article className="flex flex-col gap-1">{message}</article>
			);
		}
		default:
			return null;
	}
}
