import type { Channel } from "@rpg/core";
import { recipientsChosen } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { resolveRecipients, resolveReply, type Destination } from "./labels";

/** Shared, so an untouched composer does not get a new array on every render. */
const NOBODY: string[] = [];

/**
 * D-07: the destination of one composer (story or Conversa) of one table. What the person chose
 * stays in the store as it is; who can really receive it is worked out here, on every render, so
 * nothing ever rewrites the choice behind the person's back. `locked` while the message answers a
 * whisper: it goes to who is in it, and nobody can be added or taken out (Phase 2.1 D-10).
 */
export function useRecipients(
	tableId: string,
	channel: Channel,
): { destination: Destination; locked: boolean; choose: (to: string[]) => void } {
	const dispatch = useAppDispatch();
	const seats = useAppSelector((state) => state.table.seats);
	const mySeatId = useAppSelector((state) => state.table.mySeatId);
	const selected = useAppSelector(
		(state) => state.composer.recipients[tableId]?.[channel] ?? NOBODY,
	);
	const original = useAppSelector(
		(state) => state.composer.drafts[tableId]?.[channel]?.reply?.original,
	);
	const whisper = original?.audience.kind === "whisper" ? original : null;
	return {
		destination: whisper
			? resolveReply(whisper, selected, seats, mySeatId)
			: resolveRecipients(selected, seats, mySeatId),
		locked: whisper !== null,
		choose: (to) => dispatch(recipientsChosen({ tableId, channel, to })),
	};
}
