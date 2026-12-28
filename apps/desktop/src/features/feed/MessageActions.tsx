import { editRefusal, type CurrentEvent } from "@rpg/core";
import { EditButton } from "@/features/edit/EditButton";
import { ReplyButton } from "@/features/reply/ReplyButton";
import { useCanReply } from "@/features/reply/useReply";
import { useAppSelector } from "@/store/hooks";
import { copyTextOf } from "./copyText";
import { CopyTextButton } from "./CopyTextButton";

/**
 * What can be done with one message, at the end of its header (UI-SPEC "Opções da mensagem"):
 * answer it, and edit what this seat may edit now (core editRefusal, the rule the server applies).
 * The copy goes along with the others: a message without actions keeps the browser's own text
 * selection. `relative` keeps the sr-only text inside the feed's scroll container.
 */
export function MessageActions({ event }: { event: CurrentEvent }) {
	const { mySeatId, feed } = useAppSelector((state) => state.table);
	const canReply = useCanReply(event);
	if (mySeatId === null) return null;
	const canEdit =
		editRefusal({ original: event, seatId: mySeatId, chapters: feed.chapters }) === null;
	if (!canReply && !canEdit) return null;
	return (
		<div className="relative ml-auto flex items-center">
			{canReply && <ReplyButton event={event} />}
			<CopyTextButton text={copyTextOf(event.blocks)} />
			{canEdit && <EditButton event={event} />}
		</div>
	);
}
