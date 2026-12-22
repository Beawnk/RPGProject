import type { Channel } from "@rpg/core";
import { recipientsChosen } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { resolveRecipients, type Destination } from "./labels";

/** Shared, so an untouched composer does not get a new array on every render. */
const NOBODY: string[] = [];

/**
 * D-07: the destination of one composer (story or Conversa) of one table. What the person chose
 * stays in the store as it is; who can really receive it is worked out here, on every render, so
 * nothing ever rewrites the choice behind the person's back.
 */
export function useRecipients(
	tableId: string,
	channel: Channel,
): { destination: Destination; choose: (to: string[]) => void } {
	const dispatch = useAppDispatch();
	const seats = useAppSelector((state) => state.table.seats);
	const mySeatId = useAppSelector((state) => state.table.mySeatId);
	const selected = useAppSelector((state) => state.composer.recipients[tableId]?.[channel]);
	return {
		destination: resolveRecipients(selected ?? NOBODY, seats, mySeatId),
		choose: (to) => dispatch(recipientsChosen({ tableId, channel, to })),
	};
}
