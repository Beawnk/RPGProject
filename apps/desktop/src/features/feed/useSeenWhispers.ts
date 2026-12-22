import { useEffect, useEffectEvent, useMemo, useState, type RefObject } from "react";
import {
	addSeen,
	getSeenWhispers,
	markWhispersSeen,
	NOTHING_SEEN,
	type SeenAddition,
	type SeenWhispers,
} from "@/services/prefs";
import { useAppSelector } from "@/store/hooks";
import { countUnseenWhispers } from "./rows";
import { isNearBottom } from "./scroll";

/**
 * UI-SPEC "Contador na aba": how many whispers between players the GM has not seen in the session
 * on screen, counted from the loaded messages, and how to say that some were seen. The record
 * stays on this device and nothing is sent: the players never learn what the GM read. What was
 * seen is also held in memory, so a blocked storage changes nothing on the screen.
 */
export function useSeenWhispers() {
	const { tableId, seats, mySeatId, feed } = useAppSelector((state) => state.table);
	const chapterNumber = feed.viewedChapter;
	const key = `${tableId}/${chapterNumber}`;
	const stored = useMemo(
		() =>
			tableId === null || chapterNumber === null
				? NOTHING_SEEN
				: getSeenWhispers(tableId, chapterNumber),
		[tableId, chapterNumber],
	);
	const [held, setHeld] = useState<Record<string, SeenWhispers>>({});
	const seen = held[key] ?? stored;
	const me = seats.find((seat) => seat.id === mySeatId);
	const unseen = me ? countUnseenWhispers(feed.story?.events ?? [], me, seen) : 0;

	function markSeen(added: SeenAddition) {
		if (tableId === null || chapterNumber === null || addSeen(seen, added) === seen) return;
		markWhispersSeen(tableId, chapterNumber, added);
		setHeld((current) => ({ ...current, [key]: addSeen(current[key] ?? stored, added) }));
	}

	return { unseen, markSeen };
}

/**
 * "With the tab active and the list within 80px of the end, everything loaded becomes seen".
 * `through` is the last whisper on the list; `onSeen` is missing on every list but "Sussurros".
 * Returns the check for the scroll events; a new last whisper checks by itself. The position is
 * read from the list itself, after whatever moved it on this change.
 */
export function useMarkSeenAtEnd(
	scrollerRef: RefObject<HTMLElement | null>,
	through: number | null,
	onSeen?: (added: SeenAddition) => void,
): () => void {
	function markIfAtEnd() {
		const scroller = scrollerRef.current;
		if (!scroller || through === null || !onSeen) return;
		const { scrollTop, clientHeight, scrollHeight } = scroller;
		if (isNearBottom(scrollTop, clientHeight, scrollHeight)) onSeen({ through });
	}

	const check = useEffectEvent(markIfAtEnd);
	useEffect(() => check(), [through]);

	return markIfAtEnd;
}
