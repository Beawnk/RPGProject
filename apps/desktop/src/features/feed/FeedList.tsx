import { can } from "@rpg/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { DayDivider } from "./DayDivider";
import { EmptyFeed } from "./EmptyFeed";
import { FeedItem } from "./FeedItem";
import { NewMessagesButton } from "./NewMessagesButton";
import { buildFeedRows, hasStoryMessages, rowAuthor } from "./rows";
import { SystemLine } from "./SystemLine";
import { formatDayMonthTime } from "@/lib/format";
import { isNearBottom, scrollBehaviorFor } from "./scroll";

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
 * The feed column (UI-SPEC "Anatomia do feed" and "Rolagem"): its own scroll, the session on
 * screen oldest first with day dividers (Phase 2 D-13). Opens at the end; a new message keeps
 * following while the reader is within 80px of the end or when it is the reader's own; otherwise
 * the position stays and "Novas mensagens" appears. Messages appear without animation. The button glides to
 * the end (instant under reduced motion) and in-between positions of that glide never count as
 * "scrolled up".
 *
 * The follow decision tracks the last visible row. The table screen gives each session its own
 * instance (key), so changing session never carries over a scroll position.
 */
export function FeedList({ onOpenChapter }: { onOpenChapter: () => void }) {
	const { tableId, table, seats, mySeatId, feed } = useAppSelector((state) => state.table);
	const { story } = feed;
	const chapter = feed.chapters.find((item) => item.number === feed.viewedChapter);
	const now = useNow();
	const scrollerRef = useRef<HTMLDivElement>(null);

	const rows = story && chapter ? buildFeedRows(story, chapter, seats, now) : [];
	const last = rows[rows.length - 1];
	const lastSeq = last?.key ?? null;
	const [trackedSeq, setTrackedSeq] = useState(lastSeq);
	/** Whether the reader was within 80px of the end at the last scroll (before new rows). */
	const [atBottom, setAtBottom] = useState(true);
	const [showNew, setShowNew] = useState(false);
	/** The last seq the view already followed to the end (undefined until the first follow). */
	const followedSeqRef = useRef<string | null | undefined>(undefined);
	/** A smooth glide from the button is in flight: its in-between frames are not the reader's. */
	const glidingRef = useRef(false);

	// New rows arrived: decide here, during render, from the position before they were added.
	if (lastSeq !== trackedSeq) {
		setTrackedSeq(lastSeq);
		const own = last !== undefined && rowAuthor(last) === mySeatId;
		setShowNew(trackedSeq !== null && !atBottom && !own);
	}

	// Follow to the end on open and whenever the decision above was to follow. Skipped for a seq
	// already followed, so the run caused by the button hiding never cancels its glide.
	useLayoutEffect(() => {
		const scroller = scrollerRef.current;
		if (showNew || !scroller || followedSeqRef.current === lastSeq) return;
		followedSeqRef.current = lastSeq;
		glidingRef.current = false;
		scroller.scrollTop = scroller.scrollHeight;
	}, [lastSeq, showNew]);

	function handleScroll() {
		const scroller = scrollerRef.current;
		if (!scroller) return;
		const near = isNearBottom(scroller.scrollTop, scroller.clientHeight, scroller.scrollHeight);
		if (glidingRef.current) {
			if (!near) return;
			glidingRef.current = false;
		}
		setAtBottom(near);
		if (near) setShowNew(false);
	}

	/** The glide ended (possibly away from the end): read the final position. */
	function handleScrollEnd() {
		glidingRef.current = false;
		handleScroll();
	}

	/** The reader took over mid-glide: their own scrolling counts again at once. */
	function handleReaderScroll() {
		glidingRef.current = false;
	}

	function jumpToEnd() {
		const scroller = scrollerRef.current;
		if (scroller) {
			// Read at click time, so a change in the OS setting applies without a reload.
			const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
			const behavior = scrollBehaviorFor(reduce);
			const near = isNearBottom(scroller.scrollTop, scroller.clientHeight, scroller.scrollHeight);
			glidingRef.current = behavior === "smooth" && !near;
			scroller.scrollTo({ top: scroller.scrollHeight, behavior });
		}
		followedSeqRef.current = lastSeq;
		setAtBottom(true);
		setShowNew(false);
	}

	const mySeat = seats.find((seat) => seat.id === mySeatId);
	const role = mySeat && can(mySeat, "chapter:manage") ? "gm" : "player";

	return (
		<div className="relative min-h-0 flex-1">
			<div
				ref={scrollerRef}
				role="log"
				aria-live="polite"
				aria-label={strings.table.feedLabel}
				onScroll={handleScroll}
				onScrollEnd={handleScrollEnd}
				onWheel={handleReaderScroll}
				onTouchStart={handleReaderScroll}
				className="h-full overflow-y-auto"
			>
				<div className="mx-auto flex w-full max-w-[720px] flex-col gap-4 px-4 py-4">
					{rows.map((row) =>
						row.kind === "day" ? (
							<DayDivider key={row.key} label={row.label} />
						) : row.kind === "chapterStart" ? (
							<SystemLine
								key={row.key}
								kind="chapterStart"
								text={strings.feed.chapterStarted(row.number, formatDayMonthTime(row.openedAt))}
							/>
						) : (
							<FeedItem key={row.key} event={row.event} authorName={row.authorName} />
						),
					)}
					{mySeat &&
						(chapter === undefined ? (
							role === "gm" ? (
								<EmptyFeed
									variant="noChapter"
									role="gm"
									tableId={tableId ?? ""}
									tableName={table?.name ?? ""}
									onOpenChapter={onOpenChapter}
								/>
							) : (
								<EmptyFeed variant="noChapter" role="player" />
							)
						) : (
							story !== null &&
							chapter.closedAt === null &&
							!hasStoryMessages(story) && (
								<EmptyFeed variant="chapterOpen" role={role} number={chapter.number} />
							)
						))}
				</div>
			</div>
			{showNew && <NewMessagesButton onClick={jumpToEnd} />}
		</div>
	);
}
