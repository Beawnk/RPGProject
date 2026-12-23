import { useLayoutEffect } from "react";
import { markConversationRead } from "@/services/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { conversationRead, conversationToRead } from "@/store/tableSlice";

/**
 * FEED-03, Phase 2 D-29: with the end of the Conversa on the screen, its messages become read. The
 * pill goes away at once; a request that fails changes nothing, and the next one says more.
 */
export function useConversationRead({
	tableId,
	atBottom,
}: {
	tableId: string;
	atBottom: boolean;
}): void {
	const dispatch = useAppDispatch();
	const seq = useAppSelector(({ table }) => conversationToRead(table, tableId));

	// Before the paint, so the pill of a message seen on arrival never blinks.
	useLayoutEffect(() => {
		if (!atBottom || seq === null) return;
		dispatch(conversationRead({ tableId, seq }));
		markConversationRead(tableId, seq).catch(() => {});
	}, [dispatch, tableId, atBottom, seq]);
}
