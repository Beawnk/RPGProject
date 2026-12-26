import { can, canReopen, currentChapter, nextChapterNumber, type Chapter } from "@rpg/core";
import { cn } from "cn";
import { BookPlus, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useNow } from "@/features/feed/useNow";
import { formatChapterDates } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { openTable } from "@/store/tableSlice";
import { strings } from "@/strings";
import { chapterListState, chapterName } from "./labels";
import { ReopenButton } from "./ReopenButton";

const s = strings.chapterList;

/**
 * FEED-06, Phase 2 D-13: every session of the table, newest first, for everybody. The one on
 * screen is marked, the open one says so, and choosing a row shows that session. The GM also has
 * a pencil per row and, fixed below the rows, the next session (Phase 2 D-16); the server checks
 * both again (D-19).
 */
export function ChapterList({
	tableId,
	onChoose,
	onOpenNext,
	onEditTitle,
}: {
	tableId: string;
	onChoose: (number: number) => void;
	/** Opens D4. */
	onOpenNext: () => void;
	/** Opens D5 for this session. */
	onEditTitle: (chapter: Chapter) => void;
}) {
	const dispatch = useAppDispatch();
	const feed = useAppSelector((state) => state.table.feed);
	const listState = useAppSelector((state) => chapterListState(state.table));
	const canManage = useAppSelector(({ table }) => {
		const mySeat = table.seats.find((seat) => seat.id === table.mySeatId);
		return mySeat !== undefined && can(mySeat, "chapter:manage");
	});
	const now = useNow();
	const last = currentChapter(feed.chapters);
	const newestFirst = [...feed.chapters].sort((a, b) => b.number - a.number);

	return (
		<nav aria-label={s.label} className="flex h-full flex-col text-sm">
			<h2 className="p-4 font-semibold tracking-(--tracking-title) text-muted-foreground">
				{s.title}
			</h2>
			<div className="min-h-0 flex-1 overflow-y-auto">
				{listState === "loading" ? (
					<div className="flex flex-col gap-2 px-2" data-testid="chapters-skeleton">
						{[0, 1, 2].map((key) => (
							<Skeleton key={key} className="h-14 w-full" />
						))}
					</div>
				) : listState === "error" ? (
					<div className="flex flex-col items-start gap-2 p-4 text-muted-foreground">
						<p role="alert">{s.loadError}</p>
						<Button
							variant="link"
							className="h-auto p-0"
							onClick={() => void dispatch(openTable(tableId))}
						>
							{s.retry}
						</Button>
					</div>
				) : newestFirst.length === 0 ? (
					<p className="p-4 text-muted-foreground">{s.empty}</p>
				) : (
					<ul>
						{newestFirst.map((chapter) => {
							const current = chapter.number === feed.viewedChapter;
							const name = chapterName(chapter);
							return (
								<li
									key={chapter.number}
									className={cn(
										"flex items-center border-l-2 border-transparent hover:bg-accent",
										current && "border-foreground bg-accent",
									)}
								>
									<Button
										variant="ghost"
										aria-current={current ? "true" : undefined}
										title={name}
										className="h-auto min-h-14 min-w-0 flex-1 flex-col items-start justify-center gap-0 rounded-none px-2 text-left whitespace-normal focus-visible:-outline-offset-2"
										onClick={() => onChoose(chapter.number)}
									>
										<span className="flex max-w-full flex-wrap items-center gap-x-2">
											<span className="line-clamp-2 min-w-0 wrap-anywhere">{name}</span>
											{chapter.closedAt === null && (
												<Badge variant="secondary" className="border-border">
													{s.openBadge}
												</Badge>
											)}
										</span>
										<span className="font-normal text-muted-foreground">
											{formatChapterDates(chapter, now)}
										</span>
									</Button>
									{canManage && (
										<Tooltip>
											<TooltipTrigger asChild>
												<Button
													variant="ghost"
													size="icon"
													className="size-11 shrink-0"
													aria-label={strings.chapters.editTitle(chapter.number)}
													onClick={() => onEditTitle(chapter)}
												>
													<Pencil aria-hidden="true" />
												</Button>
											</TooltipTrigger>
											<TooltipContent>{strings.chapters.editTitleTooltip}</TooltipContent>
										</Tooltip>
									)}
								</li>
							);
						})}
					</ul>
				)}
			</div>
			{canManage && listState === "ready" && (
				<div className="flex flex-col gap-2 border-t border-border p-4">
					{last && canReopen(feed.chapters, last.number) && (
						<ReopenButton
							key={last.number}
							tableId={tableId}
							number={last.number}
							className="h-11 w-full"
						/>
					)}
					<Button className="h-11 w-full" onClick={onOpenNext}>
						<BookPlus aria-hidden="true" />
						{strings.chapters.open(nextChapterNumber(feed.chapters))}
					</Button>
				</div>
			)}
		</nav>
	);
}
