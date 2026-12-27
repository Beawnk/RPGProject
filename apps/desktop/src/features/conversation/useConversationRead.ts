import { READ_CURSOR_DELAY_MS } from "@rpg/core";
import { useEffect, useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { ApiError, isFinalRefusal, markConversationRead } from "@/services/api";
import { conversationEndShown } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { conversationRead, conversationToRead, conversationUnreadLabel } from "@/store/tableSlice";

/** How long a cursor the server did not take waits to go again. */
const READ_CURSOR_RETRY_MS = 30_000;

/**
 * FEED-03, Phase 2 D-29: the Conversa becomes read when the person is really looking at its end:
 * the list is `shown` (its tab active and, in a narrow window, the Sheet open; a Sheet that is
 * closing is still mounted, so being mounted proves nothing), within 80px of the end, in a window
 * that is visible and focused. The pill goes away at once; the server hears about it once for
 * several messages, READ_CURSOR_DELAY_MS after the last one, or when the list leaves the screen or
 * the window is hidden or closed.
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

	useEffect(() => {
		const onHidden = () => {
			if (document.visibilityState === "hidden") sender.flush();
		};
		sender.enter();
		document.addEventListener("visibilitychange", onHidden);
		window.addEventListener("pagehide", sender.flush);
		return () => {
			document.removeEventListener("visibilitychange", onHidden);
			window.removeEventListener("pagehide", sender.flush);
			sender.leave();
		};
	}, [sender]);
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

/**
 * Sends the last of several cursors. One that failed goes again while the list is mounted, unless a
 * newer one took its place: with nobody writing there would be no next one, and what was read would
 * come back as new when the app opens again.
 */
function cursorSender(tableId: string) {
	let waiting: number | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let mounted = false;
	function flush() {
		clearTimeout(timer);
		if (waiting === null) return;
		const seq = waiting;
		waiting = null;
		markConversationRead(tableId, seq).catch((error: unknown) => {
			const refused = error instanceof ApiError && isFinalRefusal(error.code);
			if (!mounted || waiting !== null || refused) return;
			waiting = seq;
			timer = setTimeout(flush, READ_CURSOR_RETRY_MS);
		});
	}
	function enter() {
		mounted = true;
	}
	function leave() {
		mounted = false;
		flush();
	}
	function add(seq: number) {
		waiting = seq;
		clearTimeout(timer);
		timer = setTimeout(flush, READ_CURSOR_DELAY_MS);
	}
	return { add, flush, enter, leave };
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
