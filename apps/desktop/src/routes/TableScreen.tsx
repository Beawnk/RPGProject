import { can, storyMissing } from "@rpg/core";
import { ArrowLeft, MessagesSquare, Users, type LucideIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ChapterRail } from "@/features/chapters/ChapterRail";
import { OpenChapterDialog } from "@/features/chapters/OpenChapterDialog";
import { StoryNotice } from "@/features/chapters/StoryNotice";
import { storyNotice } from "@/features/chapters/labels";
import { Composer } from "@/features/composer/Composer";
import { ConversationName } from "@/features/conversation/ConversationName";
import { UnreadPill } from "@/features/conversation/UnreadPill";
import { useConversationUnread } from "@/features/conversation/useConversationRead";
import { ConnectionBanner } from "@/features/connection/ConnectionBanner";
import { FeedList, type FeedViewProps } from "@/features/feed/FeedList";
import { StoryTabs } from "@/features/feed/StoryTabs";
import { InviteDialog } from "@/features/invite/InviteDialog";
import { SeatMoved } from "@/features/recovery/SeatMoved";
import { FeedOrnaments, HeaderSky } from "@/features/ornaments/TableOrnaments";
import { countOnline } from "@/features/participants/order";
import { TableColumn } from "@/features/table/TableColumn";
import { TableMenu } from "@/features/table/TableMenu";
import { sameTableId } from "@/lib/sameTableId";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { clearLastTableId } from "@/services/prefs";
import { connectTable, reconnectNow } from "@/services/socket";
import { tabChosen, type TableTab } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { loadMyTables } from "@/store/tablesSlice";
import { openTable, showChapter } from "@/store/tableSlice";
import { strings } from "@/strings";
import { openErrorKind } from "./openErrorKind";

/** Tailwind's `lg`: from here on the table's column sits beside the story. */
const WIDE = "(min-width: 64rem)";

/** Navigation state StartGate sets when it reopens the last table on its own (D-13). */
function cameFromStart(state: unknown): boolean {
	return (
		typeof state === "object" && state !== null && "fromStart" in state && state.fromStart === true
	);
}

/**
 * A header control (UI-SPEC S5 < 640px): below 640px only the icon shows, with the aria-label
 * and a Tooltip carrying the name; from 640px on, the text is visible and the Tooltip is off.
 * `content` draws the visible text when it is more than the plain label.
 */
function HeaderButton({
	icon: Icon,
	label,
	ariaLabel = label,
	content = label,
	children,
	variant,
	className,
	to,
	onClick,
}: {
	icon: LucideIcon;
	label: string;
	ariaLabel?: string;
	content?: ReactNode;
	children?: ReactNode;
	variant: "ghost" | "outline";
	className?: string;
	to?: string;
	onClick?: () => void;
}) {
	const inner = (
		<>
			<Icon aria-hidden="true" />
			<span className="hidden sm:inline">{content}</span>
			{children}
		</>
	);
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				{to ? (
					<Button asChild variant={variant} className={className} aria-label={ariaLabel}>
						<Link to={to}>{inner}</Link>
					</Button>
				) : (
					<Button variant={variant} className={className} aria-label={ariaLabel} onClick={onClick}>
						{inner}
					</Button>
				)}
			</TooltipTrigger>
			<TooltipContent className="sm:hidden">{label}</TooltipContent>
		</Tooltip>
	);
}

/** The box of FeedList's scroller, for what takes its place: nothing moves when the messages come. */
function StoryArea({ children }: { children: ReactNode }) {
	return <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">{children}</div>;
}

/** UI-SPEC "Abrindo a mesa": one wide 96px block and two 56px rows with an avatar circle. */
function FeedSkeleton() {
	return (
		<div
			className="mx-auto flex w-full max-w-[720px] flex-col gap-4 px-4 py-4"
			data-testid="feed-skeleton"
		>
			<Skeleton className="h-24 w-full" />
			{[0, 1].map((key) => (
				<div key={key} className="flex h-14 gap-2">
					<Skeleton className="size-8 shrink-0 rounded-md" />
					<Skeleton className="h-full flex-1" />
				</div>
			))}
		</div>
	);
}

/** The session chosen in the list could not be read; the composer's area below stays. */
function StoryError({ onRetry }: { onRetry: () => void }) {
	return (
		<div className="mx-auto flex w-full max-w-[720px] flex-col items-center gap-4 px-4 py-12 text-center">
			<h2 className="text-xl font-semibold">{strings.feed.loadErrorTitle}</h2>
			<p className="text-muted-foreground">{strings.feed.loadErrorBody}</p>
			<Button variant="outline" onClick={onRetry}>
				{strings.feed.retry}
			</Button>
		</div>
	);
}

/**
 * S5 Mesa: header (over the sky; the rail, the footer and the column are panels), connection band, the rail of sessions (ChapterRail), the feed column (FeedList
 * + composer) and the table's column (TableColumn, 320px from 1024px; a Sheet opened from the header below that). A failed open
 * shows "Não foi possível abrir a mesa" (retry), "Mesa não encontrada" or, on the old device of a
 * recovered seat, SeatMoved, all with the way back; a table gone while reopening it from the start
 * sends the person to S4.
 */
export function TableScreen() {
	const { tableId = "" } = useParams();
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const location = useLocation();
	const fromStart = cameFromStart(location.state);
	const { table, seats, feed, feedError, status, loadError, refused, mySeatId, online } =
		useAppSelector((state) => state.table);
	const ornaments = useAppSelector((state) => state.preferences.ornaments);
	const mainRef = useRef<HTMLElement>(null);
	const { chapters } = feed;
	const [inviteOpen, setInviteOpen] = useState(false);
	/** D4, and whether it was opened from the list of sessions (which closes under it). */
	const [chapterDialog, setChapterDialog] = useState({ open: false, fromList: false });
	const openChapterDialog = () => setChapterDialog({ open: true, fromList: false });
	const railButtonRef = useRef<HTMLButtonElement>(null);
	const [columnOpen, setColumnOpen] = useState(false);
	const tab = useAppSelector((state) => state.composer.tabByTable[tableId] ?? "conversation");
	// Mounted only when it is on screen: a hidden list cannot open at its end.
	const wide = useMediaQuery(WIDE, true);
	// The column took its place beside the story: the Sheet has nothing left to show.
	if (wide && columnOpen) setColumnOpen(false);
	const mySeat = seats.find((seat) => seat.id === mySeatId);
	const canInvite = mySeat !== undefined && can(mySeat, "invite:manage");
	const canManageChapters = mySeat !== undefined && can(mySeat, "chapter:manage");
	// Phase 2 D-15: the story takes messages only inside an open session. Until the snapshot brings
	// the seat and the chapters, the composer shows its "Conectando…" state (no notice flash).
	const notice = mySeat
		? storyNotice({ chapters, viewedChapter: feed.viewedChapter, role: mySeat.role })
		: null;
	/**
	 * Nothing to draw yet: no snapshot arrived, or the session on screen is still loading. A
	 * reload (Phase 2 D-33) keeps the old windows, so the feed stays until the new ones arrive.
	 */
	const feedLoading = feed.conversation === null || storyMissing(feed);
	/** The session on screen whose messages could not be read. */
	const failedChapter = feedLoading && feedError !== null ? feed.viewedChapter : null;
	const onlineCount = countOnline(seats, online);
	const unread = useConversationUnread(tableId);

	/** What fills the story's column, in each of the GM's tabs or alone for a player. */
	function storyColumn(feedView: FeedViewProps) {
		if (failedChapter !== null) {
			return (
				<StoryArea>
					<StoryError onRetry={() => goToChapter(failedChapter)} />
				</StoryArea>
			);
		}
		if (feedLoading) {
			return (
				<StoryArea>
					<FeedSkeleton />
				</StoryArea>
			);
		}
		return (
			<FeedList
				key={`${tableId}-${feed.viewedChapter ?? "none"}-${feedView.view ?? "all"}`}
				onOpenChapter={openChapterDialog}
				{...feedView}
			/>
		);
	}

	// Before the paint: whoever lost the seat here and joined again never sees the old refusal.
	useLayoutEffect(() => {
		void dispatch(openTable(tableId));
	}, [dispatch, tableId]);

	// FEED-07: live connection while the table is on screen (services/sync.ts brings it up to date on
	// every open). A refusal ends it, also one a command got while the socket was down: no more tickets.
	useEffect(() => (refused ? undefined : connectTable(tableId)), [tableId, refused]);

	/**
	 * Phase 2 D-13: what was clicked (a row, "Ir para…", "Tentar de novo") goes away, so the focus
	 * waits on the feed's area, and FeedList takes it once the messages are there.
	 */
	function goToChapter(number: number) {
		void dispatch(showChapter({ tableId, number }));
		mainRef.current?.focus({ preventScroll: true });
	}

	function openColumn(chosen: TableTab) {
		dispatch(tabChosen({ tableId, tab: chosen }));
		setColumnOpen(true);
	}

	const errorKind = status === "error" && loadError ? openErrorKind(loadError) : null;
	const notFound = errorKind === "notFound";
	const seatMoved = errorKind === "seatMoved";
	// A seat that moved with the table already in use is explained right here, whatever opened it.
	const neverOpened = table === null;
	const leaveForList = fromStart && (notFound || (seatMoved && neverOpened));
	const tableShown = !errorKind && !leaveForList;

	// D-13: the last table is gone, so the start never tries it again; S4 explains it.
	useEffect(() => {
		if (!leaveForList) return;
		clearLastTableId();
		const state = seatMoved ? { notice: "seatMoved", tableId } : { notice: "lastTableGone" };
		navigate("/mesas", { replace: true, state });
	}, [leaveForList, seatMoved, tableId, navigate]);

	// Phase 2 D-22: the refusal is only a code, so the table's name comes from this device's list.
	const movedName = useAppSelector(
		(state) => state.tables.moved.find((item) => sameTableId(item.tableId, tableId))?.tableName,
	);
	const nameMissing = seatMoved && neverOpened && !leaveForList;
	useEffect(() => {
		if (nameMissing) void dispatch(loadMyTables());
	}, [dispatch, nameMissing]);

	return (
		<TooltipProvider>
			<div className="flex h-svh flex-col">
				<header className="relative isolate flex h-14 shrink-0 items-center gap-2 border-b border-transparent px-4">
					{ornaments && <HeaderSky />}
					{/* D-13: the way back to the list, always visible. */}
					<HeaderButton
						icon={ArrowLeft}
						label={strings.table.backToTables}
						variant="ghost"
						to="/mesas"
					/>
					{/* From 1192px on, a long name ends before the sky of the header, drawn or not. */}
					<h1
						className="min-w-0 flex-1 truncate text-xl font-semibold tracking-(--tracking-title) table:pr-86"
						title={table?.name}
					>
						{table?.name}
					</h1>
					{tableShown && !wide && (
						<>
							<HeaderButton
								icon={MessagesSquare}
								label={strings.conversation.name}
								ariaLabel={strings.conversation.accessibleName(unread)}
								content={<ConversationName />}
								variant="outline"
								className="relative"
								onClick={() => openColumn("conversation")}
							>
								{/* Below 640px only the icon shows, and the pill sits over its corner. */}
								{unread && (
									<UnreadPill label={unread} className="absolute -top-1.5 -right-1.5 sm:static" />
								)}
							</HeaderButton>
							<HeaderButton
								icon={Users}
								label={strings.participants.title}
								ariaLabel={strings.participants.openLabel(onlineCount)}
								variant="outline"
								onClick={() => openColumn("participants")}
							>
								<span className="hidden text-muted-foreground sm:inline">
									{strings.participants.onlineCount(onlineCount)}
								</span>
							</HeaderButton>
						</>
					)}
					<TableMenu tableId={tableId} onInvite={() => setInviteOpen(true)} />
				</header>
				{canInvite && (
					<InviteDialog
						tableId={tableId}
						tableName={table?.name ?? ""}
						open={inviteOpen}
						onOpenChange={setInviteOpen}
					/>
				)}
				{/* D4: one instance for the whole screen, so it survives the state that opened it. */}
				{canManageChapters && (
					<OpenChapterDialog
						tableId={tableId}
						open={chapterDialog.open}
						onOpenChange={(open) => setChapterDialog((current) => ({ ...current, open }))}
						onCancelled={() => {
							if (chapterDialog.fromList) railButtonRef.current?.focus();
						}}
					/>
				)}
				{/* Phase 2 D-06: < 1024px, the same column opens over the feed, on the button's tab. */}
				{tableShown && (
					<Sheet open={columnOpen} onOpenChange={setColumnOpen}>
						<SheetContent
							side="right"
							aria-describedby={undefined}
							// A box that answers to Esc by itself says so, and the column around it stays: the
							// boxes of an edit discard the edit (EditBox).
							onEscapeKeyDown={(event) => {
								const target = event.target as Element | null;
								if (target?.closest("[data-owns-escape]")) event.preventDefault();
							}}
							className="w-[320px] max-w-full gap-0 bg-sidebar text-sidebar-foreground"
						>
							<SheetTitle className="sr-only">
								{tab === "conversation" ? strings.conversation.name : strings.participants.title}
							</SheetTitle>
							<TableColumn key={tableId} tableId={tableId} shown={columnOpen} inSheet />
						</SheetContent>
					</Sheet>
				)}

				{tableShown && <ConnectionBanner onRetry={reconnectNow} />}

				<div className="flex min-h-0 flex-1">
					{/* Also when the table did not open for lack of connection: its list says so. */}
					{(tableShown || errorKind === "offline") && (
						<ChapterRail
							tableId={tableId}
							buttonRef={railButtonRef}
							onShowChapter={goToChapter}
							onOpenNext={() => setChapterDialog({ open: true, fromList: true })}
						/>
					)}
					<div className="flex min-w-0 flex-1 flex-col">
						{/*
						 * Clips and isolates what is drawn behind the feed (the ornaments of the table). The
						 * margin lets the glow of the GM's tabs out; the ornaments have a clip of their own.
						 */}
						<main
							ref={mainRef}
							tabIndex={-1}
							className="relative isolate flex min-h-0 flex-1 flex-col overflow-clip outline-none [overflow-clip-margin:24px]"
						>
							{ornaments && <FeedOrnaments />}
							{/* D-07: the still dots of the feed are part of the theme, behind the ornaments. */}
							<div
								aria-hidden="true"
								className="feed-dots pointer-events-none absolute inset-0 -z-20"
							/>
							{leaveForList ? null : seatMoved ? (
								<SeatMoved tableName={table?.name ?? movedName} />
							) : errorKind ? (
								<div className="min-h-0 flex-1 overflow-y-auto">
									<div className="mx-auto flex w-full max-w-[720px] flex-col items-center gap-4 px-4 pt-12 text-center">
										<h2 className="text-xl font-semibold">
											{notFound ? strings.table.notFoundTitle : strings.table.openErrorTitle}
										</h2>
										<p className="text-muted-foreground">
											{notFound ? strings.table.notFoundBody : strings.table.openErrorBody}
										</p>
										<div className="flex flex-wrap justify-center gap-2">
											{!notFound && (
												<Button onClick={() => void dispatch(openTable(tableId))}>
													{strings.table.retry}
												</Button>
											)}
											<Button asChild variant="outline">
												<Link to="/mesas">{strings.table.backToTablesLong}</Link>
											</Button>
										</div>
									</div>
								</div>
							) : (
								<StoryTabs tableId={tableId}>{storyColumn}</StoryTabs>
							)}
						</main>

						{tableShown && (
							<footer className="panel panel-composer shrink-0 border-t border-transparent p-4">
								<div className="mx-auto w-full max-w-[720px]">
									{notice ? (
										<StoryNotice
											tableId={tableId}
											notice={notice}
											onShowChapter={goToChapter}
											onOpenChapter={openChapterDialog}
										/>
									) : (
										<Composer tableId={tableId} />
									)}
								</div>
							</footer>
						)}
					</div>

					{/* Phase 2 D-06: >= 1024px, the table's column (Conversa and participants) in sight. */}
					{tableShown && wide && (
						<aside className="panel w-[320px] shrink-0 border-l border-transparent text-sidebar-foreground">
							<TableColumn key={tableId} tableId={tableId} shown />
						</aside>
					)}
				</div>
			</div>
		</TooltipProvider>
	);
}
