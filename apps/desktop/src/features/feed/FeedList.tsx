import { can } from "@rpg/core";
import { useEffect } from "react";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { DayDivider } from "./DayDivider";
import { EmptyFeed } from "./EmptyFeed";
import { FeedItem } from "./FeedItem";
import { NewMessagesButton } from "./NewMessagesButton";
import { buildFeedRows, hasStoryMessages, rowAuthor } from "./rows";
import { SystemLine } from "./SystemLine";
import { formatDayMonthTime } from "@/lib/format";
import { useFeedScroll } from "./useFeedScroll";
import { useNow } from "./useNow";

/**
 * The feed column (UI-SPEC "Anatomia do feed"): its own scroll (useFeedScroll), the session on
 * screen oldest first with day dividers (Phase 2 D-13). Messages appear without animation. The
 * table screen gives each session its own instance (key), so changing session never carries over
 * a scroll position. An old session chosen in the list opens at its beginning.
 */
export function FeedList({ onOpenChapter }: { onOpenChapter: () => void }) {
	const { tableId, table, seats, mySeatId, feed, feedOpening } = useAppSelector(
		(state) => state.table,
	);
	const { story } = feed;
	const chapter = feed.chapters.find((item) => item.number === feed.viewedChapter);
	const now = useNow();

	const rows = story && chapter ? buildFeedRows(story, chapter, seats, now) : [];
	const last = rows[rows.length - 1];
	const { scrollerRef, showNew, jumpToEnd, scrollerProps } = useFeedScroll({
		lastRowKey: last?.key ?? null,
		ownLast: last !== undefined && rowAuthor(last) === mySeatId,
		opening: feedOpening,
		initial: feed.openedFrom,
	});

	// Whoever chose a session left the focus on the area where it loads (TableScreen's main): it
	// goes on to the messages, unless the person moved it meanwhile.
	useEffect(() => {
		const scroller = scrollerRef.current;
		if (scroller && scroller.closest("main") === document.activeElement) {
			scroller.focus({ preventScroll: true });
		}
	}, [scrollerRef]);

	const mySeat = seats.find((seat) => seat.id === mySeatId);
	const role = mySeat && can(mySeat, "chapter:manage") ? "gm" : "player";

	return (
		<div className="relative min-h-0 flex-1">
			<div
				ref={scrollerRef}
				role="log"
				tabIndex={-1}
				aria-live="polite"
				aria-label={strings.table.feedLabel}
				{...scrollerProps}
				className="h-full overflow-y-auto -outline-offset-2"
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
							!hasStoryMessages(story) &&
							(chapter.closedAt === null ? (
								<EmptyFeed variant="chapterOpen" role={role} number={chapter.number} />
							) : (
								<p className="text-center text-sm text-muted-foreground">
									{strings.feed.chapterClosedEmpty}
								</p>
							))
						))}
				</div>
			</div>
			{showNew && <NewMessagesButton onClick={jumpToEnd} />}
		</div>
	);
}
