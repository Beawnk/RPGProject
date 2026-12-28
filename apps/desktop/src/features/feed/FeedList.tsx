import { can } from "@rpg/core";
import { cn } from "cn";
import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { listOpening, loadStoryEnd, storyEndCancelled } from "@/store/tableSlice";
import { strings } from "@/strings";
import { DayDivider } from "./DayDivider";
import { EmptyFeed } from "./EmptyFeed";
import { FeedItem } from "./FeedItem";
import { FloatingButton } from "./FloatingButton";
import { PageEdge } from "./PageEdge";
import { buildFeedRows, hasStoryMessages, rowAuthor } from "./rows";
import { SystemLine } from "./SystemLine";
import { formatDayMonthTime } from "@/lib/format";
import { useIsEditingIn } from "@/features/edit/editing";
import type { SeenAddition } from "@/services/prefs";
import { ROW_ATTRIBUTE, useFeedPaging } from "./useFeedPaging";
import { useFeedScroll } from "./useFeedScroll";
import { useJumpToMessage } from "./useJumpToMessage";
import { useNow } from "./useNow";
import { useMarkSeenAtEnd } from "./useSeenWhispers";
import { WhisperLine } from "./WhisperLine";

/** How one of the GM's tabs draws the feed (StoryTabs); nothing of it for a player. */
export interface FeedViewProps {
	view?: "all" | "story" | "whispers";
	/** "story": "Ver" of a compact line, with its first whisper. */
	onViewWhisper?: (seq: number) => void;
	/** "whispers": the whisper to open on, read when the list mounts. */
	jumpTo?: number | null;
	onJumped?: () => void;
	/** "whispers": what the reader has now seen. */
	onSeen?: (added: SeenAddition) => void;
}

/**
 * The feed column (UI-SPEC "Anatomia do feed"): its own scroll (useFeedScroll), the session on
 * screen oldest first with day dividers (Phase 2 D-13). Messages appear without animation. The
 * table screen gives each session its own instance (key), so changing session never carries over
 * a scroll position. An old session chosen in the list opens at its beginning. What does not fit
 * in the window is loaded page by page (useFeedPaging), without moving the line being read; "Ir
 * para o fim" goes over what is in between.
 * The GM's two views (Phase 2 UI-SPEC, rows.ts) share all of this; each has its own instance.
 */
export function FeedList({
	onOpenChapter,
	view = "all",
	onViewWhisper,
	jumpTo = null,
	onJumped,
	onSeen,
}: { onOpenChapter: () => void } & FeedViewProps) {
	const dispatch = useAppDispatch();
	const { tableId, table, seats, mySeatId, feed, storyEnd } = useAppSelector(
		(state) => state.table,
	);
	const opening = useAppSelector((state) => listOpening(state.table, "story"));
	const { story } = feed;
	const chapter = feed.chapters.find((item) => item.number === feed.viewedChapter);
	const now = useNow();
	const mySeat = seats.find((seat) => seat.id === mySeatId);

	const rows =
		story && chapter
			? buildFeedRows(
					story,
					chapter,
					seats,
					now,
					view === "story" && mySeat
						? { view, viewer: mySeat }
						: { view: view === "whispers" ? view : "all" },
				)
			: [];
	/** UI-SPEC: said only once nothing before nor after could still hold a whisper. */
	const noWhispers =
		view === "whispers" &&
		!story?.hasMoreBefore &&
		!story?.hasMoreAfter &&
		!rows.some((row) => row.kind === "event");
	const last = rows[rows.length - 1];
	const reachesEnd = !story?.hasMoreAfter;
	const { scrollerRef, button, jumpToEnd, placeAt, resumeGlide, scrollerProps } = useFeedScroll({
		lastRowKey: last?.key ?? null,
		ownLast: last !== undefined && rowAuthor(last) === mySeatId,
		opening,
		initial: feed.openedFrom,
		reachesEnd,
		editing: useIsEditingIn(rows),
		onReaderScroll: () => {
			if (storyEnd.status === "loading") dispatch(storyEndCancelled());
		},
	});
	const jump = useJumpToMessage(scrollerRef, jumpTo, onJumped);
	const paging = useFeedPaging({ scrollerRef, channel: "story", placeAt, resumeGlide });
	const markIfAtEnd = useMarkSeenAtEnd(
		scrollerRef,
		last?.kind === "event" ? last.event.seq : null,
		onSeen,
	);

	// Whoever chose a session left the focus on the area where it loads (TableScreen's main): it
	// goes on to the messages, unless the person moved it meanwhile.
	useEffect(() => {
		const scroller = scrollerRef.current;
		if (scroller && scroller.closest("main") === document.activeElement) {
			scroller.focus({ preventScroll: true });
		}
	}, [scrollerRef]);

	// Whoever leaves the list gave up on going to its end.
	useEffect(() => () => void dispatch(storyEndCancelled()), [dispatch]);

	/** UI-SPEC "Fim não carregado": only the last page is asked for, and the list opens again there. */
	function goToEnd() {
		if (reachesEnd) jumpToEnd();
		else if (tableId !== null && chapter) {
			void dispatch(loadStoryEnd({ tableId, number: chapter.number }));
		}
	}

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
				onScroll={() => {
					scrollerProps.onScroll();
					paging.handleScroll();
					markIfAtEnd();
				}}
				// overflow-anchor off: useFeedPaging keeps the position, and the browser would move it again.
				// The scrollbar's place is always kept, so the first full screen moves nothing sideways.
				className="h-full overflow-y-auto -outline-offset-2 [overflow-anchor:none] [scrollbar-gutter:stable]"
			>
				<div className="mx-auto flex w-full max-w-[720px] flex-col gap-4 px-4 py-4">
					<PageEdge direction="older" status={paging.older} onRetry={paging.retryOlder} />
					{rows.map((row) =>
						row.kind === "day" ? (
							<DayDivider key={row.key} label={row.label} />
						) : row.kind === "chapterStart" ? (
							<SystemLine
								key={row.key}
								kind="chapterStart"
								text={strings.feed.chapterStarted(row.number, formatDayMonthTime(row.openedAt))}
							/>
						) : row.kind === "whisperGroup" ? (
							// The React key follows the first whisper (a live one keeps the focus on "Ver");
							// the reading position follows the newest (see rows.ts).
							<div key={`whispers-from-${row.seqs[0]}`} {...{ [ROW_ATTRIBUTE]: row.key }}>
								<WhisperLine
									names={row.names}
									count={row.count}
									onView={() => onViewWhisper?.(row.seqs[0]!)}
								/>
							</div>
						) : (
							<div
								key={row.key}
								{...{ [ROW_ATTRIBUTE]: row.key }}
								{...(row.event.seq === jump.target && {
									tabIndex: -1,
									className: cn(
										"rounded-lg [&>article]:motion-safe:transition-colors [&>article]:motion-safe:duration-150",
										jump.lit && "[&>article]:bg-accent",
									),
								})}
							>
								<FeedItem event={row.event} authorName={row.authorName} />
							</div>
						),
					)}
					{noWhispers && (
						<p className="py-12 text-center text-sm text-muted-foreground">
							{strings.whisper.noneInChapter}
						</p>
					)}
					{view !== "whispers" &&
						mySeat &&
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
					<PageEdge direction="newer" status={paging.newer} onRetry={paging.retryNewer} />
				</div>
			</div>
			{button && (
				<FloatingButton
					face={button}
					status={storyEnd.status}
					listRef={scrollerRef}
					onPress={goToEnd}
				/>
			)}
		</div>
	);
}
