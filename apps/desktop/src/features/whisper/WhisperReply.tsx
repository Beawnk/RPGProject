import { openChapterOf, type Channel, type TableEvent } from "@rpg/core";
import { Reply } from "lucide-react";
import { Button } from "@/components/ui/button";
import { COMPOSER_IDS } from "@/features/composer/ids";
import { recipientsChosen } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { replyRecipients } from "./labels";

/**
 * UI-SPEC "Responder em sussurro": points the composer the whisper came from at its author and
 * the other people in it, and moves the focus there. Not offered to the author, when nobody
 * would be left to answer, or in the story while no session is open (there is no composer).
 */
export function WhisperReply({ event }: { event: TableEvent }) {
	const dispatch = useAppDispatch();
	const { tableId, seats, mySeatId, feed } = useAppSelector((state) => state.table);
	const channel: Channel = event.type === "ooc" ? "conversation" : "story";
	const to = replyRecipients(event, seats, mySeatId);
	const canWrite = channel === "conversation" || openChapterOf(feed.chapters) !== null;
	if (tableId === null || to.length === 0 || !canWrite) return null;
	return (
		<Button
			type="button"
			variant="link"
			className="ml-auto h-6 gap-1 p-0 has-[>svg]:px-0"
			onClick={() => {
				dispatch(recipientsChosen({ tableId, channel, to }));
				document.getElementById(COMPOSER_IDS[channel])?.focus();
			}}
		>
			<Reply aria-hidden="true" />
			{strings.whisper.reply}
		</Button>
	);
}
