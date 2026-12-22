import { cn } from "cn";
import { BookOpen } from "lucide-react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { ChapterList } from "./ChapterList";
import { chapterListState, chapterName } from "./labels";

const s = strings.chapterList;

/**
 * The left edge of the table (Phase 2 D-13, author's choice): a 56px rail, always there, with the
 * number of the session on screen and whether it is open, and the list of sessions it opens over
 * the feed and the composer, which never move.
 */
export function ChapterRail({
	tableId,
	onShowChapter,
}: {
	tableId: string;
	/** Puts a session on screen (owned by the table screen, which moves the focus too). */
	onShowChapter: (number: number) => void;
}) {
	const feed = useAppSelector((state) => state.table.feed);
	const listState = useAppSelector((state) => chapterListState(state.table));
	const [open, setOpen] = useState(false);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const listRef = useRef<HTMLDivElement>(null);

	const viewed =
		listState === "ready"
			? feed.chapters.find((chapter) => chapter.number === feed.viewedChapter)
			: undefined;
	const label = viewed
		? s.reading(chapterName(viewed), viewed.closedAt === null)
		: listState === "ready"
			? s.readingNone
			: s.title;

	/** Closes the list. A focus that was inside it goes back to the button. */
	function close() {
		if (listRef.current?.contains(document.activeElement)) buttonRef.current?.focus();
		setOpen(false);
	}

	return (
		<Popover open={open} onOpenChange={(isOpen) => (isOpen ? setOpen(true) : close())}>
			<PopoverAnchor asChild>
				<div className="relative z-20 flex w-14 shrink-0 flex-col items-center border-r border-sidebar-border bg-sidebar py-2 text-sidebar-foreground">
					<Tooltip>
						<TooltipTrigger asChild>
							<PopoverTrigger asChild aria-haspopup={undefined}>
								<Button
									ref={buttonRef}
									variant="ghost"
									className="h-auto min-h-11 w-11 flex-col gap-1 px-0"
									aria-label={label}
								>
									<BookOpen className="size-5" aria-hidden="true" />
									{viewed && (
										<>
											<span>{viewed.number}</span>
											<span
												data-testid="chapter-dot"
												className={cn(
													"size-2 rounded-full",
													viewed.closedAt === null
														? "bg-foreground"
														: "border-2 border-muted-foreground",
												)}
											/>
										</>
									)}
								</Button>
							</PopoverTrigger>
						</TooltipTrigger>
						{!open && <TooltipContent side="right">{s.title}</TooltipContent>}
					</Tooltip>
				</div>
			</PopoverAnchor>
			{/*
			 * Drawn in place, not in a portal, so Tab goes from the button to the list and from there
			 * to the feed. It is a `nav` behind a button, not a dialog.
			 */}
			<PopoverPrimitive.Content
				ref={listRef}
				role={undefined}
				side="right"
				align="start"
				sideOffset={0}
				avoidCollisions={false}
				className="z-30 h-(--radix-popper-anchor-height) w-[280px] max-w-[calc(100vw-56px)] border-r border-sidebar-border bg-sidebar text-sidebar-foreground shadow-md outline-hidden data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
				onOpenAutoFocus={(event) => {
					const list = event.currentTarget as HTMLElement | null;
					const row = list?.querySelector<HTMLElement>("[aria-current=true]");
					// Without a session on screen, Radix focuses the first control.
					if (!row) return;
					event.preventDefault();
					row.focus();
				}}
				// close() already decided where the focus goes.
				onCloseAutoFocus={(event) => event.preventDefault()}
			>
				<ChapterList
					tableId={tableId}
					onChoose={(number) => {
						setOpen(false);
						onShowChapter(number);
					}}
				/>
			</PopoverPrimitive.Content>
		</Popover>
	);
}
