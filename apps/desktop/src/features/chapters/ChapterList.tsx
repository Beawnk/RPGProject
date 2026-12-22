import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useNow } from "@/features/feed/useNow";
import { formatChapterDates } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { openTable } from "@/store/tableSlice";
import { strings } from "@/strings";
import { chapterListState, chapterName } from "./labels";

const s = strings.chapterList;

/**
 * FEED-06, Phase 2 D-13: every session of the table, newest first, for everybody. The one on
 * screen is marked, the open one says so, and choosing a row shows that session.
 */
export function ChapterList({
	tableId,
	onChoose,
}: {
	tableId: string;
	onChoose: (number: number) => void;
}) {
	const dispatch = useAppDispatch();
	const feed = useAppSelector((state) => state.table.feed);
	const listState = useAppSelector((state) => chapterListState(state.table));
	const now = useNow();
	const newestFirst = [...feed.chapters].sort((a, b) => b.number - a.number);

	return (
		<nav aria-label={s.label} className="flex h-full flex-col text-sm">
			<h2 className="p-4 font-semibold text-muted-foreground">{s.title}</h2>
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
										className="h-auto min-h-14 min-w-0 flex-1 flex-col items-start justify-center gap-0 rounded-none px-2 text-left whitespace-normal focus-visible:ring-inset"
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
								</li>
							);
						})}
					</ul>
				)}
			</div>
		</nav>
	);
}
