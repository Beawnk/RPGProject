import type { Chapter } from "@rpg/core";
import { cn } from "cn";
import { BookOpen } from "lucide-react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { RailLantern } from "@/features/ornaments/TableOrnaments";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { ChapterList } from "./ChapterList";
import { ChapterTitleDialog } from "./ChapterTitleDialog";
import { chapterListState, chapterName } from "./labels";
import { useHoverOpen } from "./useHoverOpen";

const s = strings.chapterList;

/**
 * The button keeps its 44px, which reach the frame of the rail, and the background is drawn
 * smaller, 4px away from the frame (G-02.2-8a): both have the frame color and would join. The half
 * pixel is because the rail is 43px wide inside the frame and the button is centered in it: without
 * it the browser rounds the background to one side.
 */
const BACKGROUND =
	"relative isolate before:absolute before:inset-x-[4.5px] before:inset-y-0.5 before:-z-10 before:rounded-(--radius-control) group-hover/rail:before:bg-frame hover:bg-transparent hover:before:bg-frame";

/** Focuses the row of the session on screen; false when the list has none. */
function focusRow(list: HTMLElement | null): boolean {
	const row = list?.querySelector<HTMLElement>("[aria-current=true]");
	row?.focus();
	return row != null;
}

/**
 * The left edge of the table (Phase 2 D-13, author's choice): a 56px rail, always there, with the
 * number of the session on screen and whether it is open, and the list of sessions it opens over
 * the feed and the composer, which never move.
 *
 * A mouse resting on the rail opens the list without touching the focus, so nobody stops typing;
 * a click, a touch or the keyboard opens it at once with the focus inside. While it is open a
 * transparent layer takes the clicks meant for the rest of the screen: the first one only closes
 * the list (author's decision, to observe in the UAT).
 */
export function ChapterRail({
	tableId,
	buttonRef,
	onShowChapter,
	onOpenNext,
}: {
	tableId: string;
	/** The rail's button: where the focus goes back to when a dialog opened from the list closes. */
	buttonRef: RefObject<HTMLButtonElement | null>;
	/** Puts a session on screen (owned by the table screen, which moves the focus too). */
	onShowChapter: (number: number) => void;
	/** Opens D4 (owned by the table screen). */
	onOpenNext: () => void;
}) {
	const feed = useAppSelector((state) => state.table.feed);
	const listState = useAppSelector((state) => chapterListState(state.table));
	const ornaments = useAppSelector((state) => state.preferences.ornaments);
	const hover = useHoverOpen({ openDelay: 300, closeDelay: 500 });
	const open = hover.openedBy !== null;
	const listRef = useRef<HTMLDivElement>(null);
	const layerRef = useRef<HTMLDivElement>(null);
	/** D5: the session it is about, which stays while the dialog fades out. */
	const [editing, setEditing] = useState<{ chapter: Chapter; open: boolean } | null>(null);

	const viewed =
		listState === "ready"
			? feed.chapters.find((chapter) => chapter.number === feed.viewedChapter)
			: undefined;
	const label = viewed
		? s.reading(chapterName(viewed), viewed.closedAt === null)
		: listState === "ready"
			? s.readingNone
			: s.title;

	/**
	 * Closes the list. A focus that was inside it goes back to the button, and so does one that got
	 * lost with a control that went away ("Reabrir Sessão {n}") in a list opened by a command.
	 */
	function close() {
		const focused = document.activeElement;
		const lost = hover.openedBy === "command" && focused === document.body;
		if (lost || listRef.current?.contains(focused)) buttonRef.current?.focus();
		hover.close();
	}

	/** The button: opens, closes, or keeps for good a list that only the mouse was holding open. */
	function handleButton() {
		if (hover.openedBy === "command") return close();
		hover.openByCommand();
		if (open) focusRow(listRef.current);
	}

	return (
		<Popover open={open} onOpenChange={(isOpen) => (isOpen ? hover.openByCommand() : close())}>
			{open && (
				<div
					ref={layerRef}
					data-testid="chapters-layer"
					aria-hidden="true"
					className="fixed inset-0 z-[29]"
					// The press must not take the focus from where it is (the composer, usually).
					onMouseDown={(event) => event.preventDefault()}
					onClick={close}
				/>
			)}
			{/* Not a box of its own: it only tells the mouse on the rail and on the list from outside. */}
			<div className="flex shrink-0" {...hover.hoverProps}>
				<PopoverAnchor asChild>
					<div
						className={cn(
							"panel group/rail relative z-20 flex w-14 shrink-0 flex-col items-center border-r border-transparent py-2 text-sidebar-foreground",
							open && "z-30",
						)}
					>
						{/*
						 * By default the drawn tip itself notices that the mouse left. The open list takes this
						 * one off the screen, so it would stay open and come back when the list closes.
						 */}
						<Tooltip disableHoverableContent>
							<TooltipTrigger
								asChild
								onFocus={(event) => {
									// Only the keyboard shows it by focus: close() gives the focus back after a click too.
									if (!event.currentTarget.matches(":focus-visible")) event.preventDefault();
								}}
							>
								<PopoverTrigger asChild aria-haspopup={undefined}>
									<Button
										ref={buttonRef}
										variant="ghost"
										className={cn(
											"h-auto min-h-11 w-11 flex-col gap-1 px-0 transition-none",
											BACKGROUND,
											open && "before:bg-frame",
										)}
										aria-label={label}
										onClick={(event) => {
											// In place of Radix's own toggle.
											event.preventDefault();
											handleButton();
										}}
									>
										<BookOpen className="size-5 text-rail-icon" aria-hidden="true" />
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
						{/* Inside the rail's own stacking context: over its panel, under its button. */}
						{ornaments && <RailLantern />}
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
					// With 6px less than the rail, 3px of room above and below the list.
					alignOffset={3}
					avoidCollisions={false}
					className="z-30 h-[calc(var(--radix-popper-anchor-height)-6px)] w-[280px] max-w-[calc(100vw-56px)] overflow-hidden rounded-xl border border-frame bg-sidebar p-0.5 text-sidebar-foreground inset-ring-2 inset-ring-frame shadow-(--shadow-panel) outline-hidden data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
					onOpenAutoFocus={(event) => {
						// Opened by the mouse, the focus stays where it is. Opened by a command without a
						// session on screen, Radix focuses the first control.
						if (hover.openedBy === "hover" || focusRow(listRef.current)) event.preventDefault();
					}}
					// The layer closes the list, with the click it took. Radix would close it at the press
					// of any button but the main one, and the rest of it would reach what is below.
					onPointerDownOutside={(event) => {
						if (event.target === layerRef.current) event.preventDefault();
					}}
					// close() already decided where the focus goes.
					onCloseAutoFocus={(event) => event.preventDefault()}
				>
					<ChapterList
						tableId={tableId}
						onChoose={(number) => {
							hover.close();
							onShowChapter(number);
						}}
						onOpenNext={() => {
							hover.close();
							onOpenNext();
						}}
						onEditTitle={(chapter) => {
							hover.close();
							setEditing({ chapter, open: true });
						}}
					/>
				</PopoverPrimitive.Content>
			</div>
			{editing && (
				<ChapterTitleDialog
					tableId={tableId}
					chapter={editing.chapter}
					open={editing.open}
					onOpenChange={(isOpen) => setEditing({ ...editing, open: isOpen })}
					onClosed={() => buttonRef.current?.focus()}
				/>
			)}
		</Popover>
	);
}
