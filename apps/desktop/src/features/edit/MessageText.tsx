import { channelOf, type CurrentEvent } from "@rpg/core";
import { BlockList } from "@/features/feed/BlockList";
import { EditBox } from "./EditBox";
import { useEditingOf } from "./editing";

/** What a message says, or the box to edit it in its place (UI-SPEC "Edição no lugar"). */
export function MessageText({ event }: { event: CurrentEvent }) {
	const editing = useEditingOf(event.seq);
	if (editing) return <EditBox editing={editing} event={event} />;
	return <BlockList blocks={event.blocks} size={channelOf(event)} />;
}
