import { READ_CURSOR_DELAY_MS } from "@rpg/core";
import { useEffect, useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { markConversationRead } from "@/services/api";
import { conversationEndShown } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { conversationRead, conversationToRead, conversationUnreadLabel } from "@/store/tableSlice";

/**
 * FEED-03, Phase 2 D-29: the Conversa becomes read when the person is really looking at its end:
 * the list is `shown` (its tab active and, in a narrow window, the Sheet open; a Sheet that is
 * closing is still mounted, so being mounted proves nothing), within 80px of the end, in a window
 * that is visible and focused. The pill goes away at once; the server hears about it once for
 * several messages, READ_CURSOR_DELAY_MS after the last one, or when the list leaves the screen.
 */
export function useConversationRead({
	tableId,
	shown,
	atBottom,
}: {
	tableId: string;
	shown: boolean;
	atBottom: boolean;
}): void {
	const dispatch = useAppDispatch();
	const focused = useSyncExternalStore(subscribeToFocus, isWindowFocused);
	const seq = useAppSelector(({ table }) => conversationToRead(table, tableId));
	const sender = useMemo(() => cursorSender(tableId), [tableId]);
	const endShown = shown && atBottom;

	// Both before the paint, so the pill of a message seen on arrival never blinks.
	useLayoutEffect(() => {
		if (!endShown) return;
		dispatch(conversationEndShown(tableId));
		return () => {
			dispatch(conversationEndShown(null));
		};
	}, [dispatch, tableId, endShown]);

	useLayoutEffect(() => {
		if (!endShown || !focused || seq === null) return;
		dispatch(conversationRead({ tableId, seq }));
		sender.add(seq);
	}, [dispatch, tableId, endShown, focused, seq, sender]);

	useEffect(() => sender.flush, [sender]);
}

/**
 * What the pill of this table's Conversa says, or null for no pill: nothing is new, or its end is
 * already on the screen (UI-SPEC "Não lidas"), even when the window has no focus.
 */
export function useConversationUnread(tableId: string): string | null {
	const endShown = useAppSelector((state) => state.composer.conversationEndShown === tableId);
	const label = useAppSelector(({ table }) => conversationUnreadLabel(table));
	return endShown ? null : label;
}

/** Sends the last of several cursors. A failure is not repeated: the next cursor says more. */
function cursorSender(tableId: string) {
	let waiting: number | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;
	function flush() {
		clearTimeout(timer);
		if (waiting === null) return;
		markConversationRead(tableId, waiting).catch(() => {});
		waiting = null;
	}
	function add(seq: number) {
		waiting = seq;
		clearTimeout(timer);
		timer = setTimeout(flush, READ_CURSOR_DELAY_MS);
	}
	return { add, flush };
}

function isWindowFocused(): boolean {
	return document.visibilityState === "visible" && document.hasFocus();
}

function subscribeToFocus(onChange: () => void): () => void {
	window.addEventListener("focus", onChange);
	window.addEventListener("blur", onChange);
	document.addEventListener("visibilitychange", onChange);
	return () => {
		window.removeEventListener("focus", onChange);
		window.removeEventListener("blur", onChange);
		document.removeEventListener("visibilitychange", onChange);
	};
}
