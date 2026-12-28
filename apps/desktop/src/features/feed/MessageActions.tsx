import { editRefusal, type CurrentEvent } from "@rpg/core";
import { EditButton } from "@/features/edit/EditButton";
import { useAppSelector } from "@/store/hooks";
import { copyTextOf } from "./copyText";
import { CopyTextButton } from "./CopyTextButton";

/**
 * What can be done with one message, at the end of its header (UI-SPEC "Opções de mensagem").
 * Today only what this seat may edit now has any (core editRefusal, the rule the server applies).
 * The copy goes along with the others: a message without actions keeps the browser's own text
 * selection. `relative` keeps the sr-only text inside the feed's scroll container.
 */
export function MessageActions({ event }: { event: CurrentEvent }) {
	const { mySeatId, feed } = useAppSelector((state) => state.table);
	if (mySeatId === null) return null;
	const refusal = editRefusal({ original: event, seatId: mySeatId, chapters: feed.chapters });
	if (refusal !== null) return null;
	return (
		<div className="relative ml-auto flex items-center">
			<CopyTextButton text={copyTextOf(event.blocks)} />
			<EditButton event={event} />
		</div>
	);
}
