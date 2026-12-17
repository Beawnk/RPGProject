import { can } from "@rpg/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { DayDivider } from "./DayDivider";
import { EmptyFeed } from "./EmptyFeed";
import { FeedItem } from "./FeedItem";
import { NewMessagesButton } from "./NewMessagesButton";
import { buildFeedRows, hasStoryMessages } from "./rows";
import { isNearBottom } from "./scroll";

/**
 * "Now" for the day labels, refreshed at the next local midnight so "Hoje"/"Ontem" stay right
 * through a session that crosses midnight with the table open.
 */
function useNow(): number {
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const midnight = new Date(now);
		midnight.setHours(24, 0, 0, 0);
		const id = setTimeout(() => setNow(Date.now()), midnight.getTime() - Date.now() + 1000);
		return () => clearTimeout(id);
	}, [now]);
	return now;
}

/**
 * The feed column (UI-SPEC "Anatomia do feed" and "Rolagem"): its own scroll, whole feed
 * oldest first with day dividers (D-11). Opens at the end; a new message keeps following while
 * the reader is within 80px of the end or when it is the reader's own; otherwise the position
 * stays and "Novas mensagens" appears. Messages appear without animation.
 */
export function FeedList() {
	const { tableId, table, seats, events, mySeatId } = useAppSelector((state) => state.table);
	const now = useNow();
	const scrollerRef = useRef<HTMLDivElement>(null);

	const last = events[events.length - 1];
	const lastSeq = last?.seq ?? null;
	const [trackedSeq, setTrackedSeq] = useState(lastSeq);
	/** Whether the reader was within 80px of the end at the last scroll (before new rows). */
	const [atBottom, setAtBottom] = useState(true);
	const [showNew, setShowNew] = useState(false);

	// New rows arrived: decide here, during render, from the position before they were added.
	if (lastSeq !== trackedSeq) {
		setTrackedSeq(lastSeq);
		const own = last !== undefined && last.seatId === mySeatId;
		setShowNew(trackedSeq !== null && !atBottom && !own);
	}

	// Follow to the end on open and whenever the decision above was to follow.
	useLayoutEffect(() => {
		const scroller = scrollerRef.current;
		if (showNew || !scroller) return;
		scroller.scrollTop = scroller.scrollHeight;
	}, [lastSeq, showNew]);

	function handleScroll() {
		const scroller = scrollerRef.current;
		if (!scroller) return;
		const near = isNearBottom(scroller.scrollTop, scroller.clientHeight, scroller.scrollHeight);
		setAtBottom(near);
		if (near) setShowNew(false);
	}

	function jumpToEnd() {
		const scroller = scrollerRef.current;
		if (scroller) scroller.scrollTop = scroller.scrollHeight;
		setAtBottom(true);
		setShowNew(false);
	}

	const rows = buildFeedRows(events, seats, now);
	const mySeat = seats.find((seat) => seat.id === mySeatId);

	return (
		<div className="relative min-h-0 flex-1">
			<div
				ref={scrollerRef}
				role="log"
				aria-live="polite"
				aria-label={strings.table.feedLabel}
				onScroll={handleScroll}
				className="h-full overflow-y-auto"
			>
				<div className="mx-auto flex w-full max-w-[720px] flex-col gap-4 px-4 py-4">
					{rows.map((row) =>
						row.kind === "day" ? (
							<DayDivider key={row.key} label={row.label} />
						) : (
							<FeedItem key={row.key} event={row.event} authorName={row.authorName} />
						),
					)}
					{mySeat &&
						!hasStoryMessages(events) &&
						(can(mySeat, "invite:manage") ? (
							<EmptyFeed variant="gm" tableId={tableId ?? ""} tableName={table?.name ?? ""} />
						) : (
							<EmptyFeed variant="player" />
						))}
				</div>
			</div>
			{showNew && <NewMessagesButton onClick={jumpToEnd} />}
		</div>
	);
}
