import { useCallback, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { storyTabChosen, type StoryTab } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import type { FeedViewProps } from "./FeedList";
import { useWhileOpen, type WayBack } from "./useMessageJump";
import { useSeenWhispers } from "./useSeenWhispers";

/**
 * UI-SPEC "Abas do mestre" (G-02.2-8d): two buttons of 36px, the active one drawn like "Enviar" with
 * its glow, so they do not read as part of the story. The `before:` takes the click in the whole
 * 48px of the bar.
 */
const TRIGGER = [
	"h-full flex-none border-0 px-4 text-foreground before:absolute before:inset-x-0 before:-inset-y-1.5",
	"data-[state=inactive]:bg-card data-[state=inactive]:inset-ring-2 data-[state=inactive]:inset-ring-frame data-[state=inactive]:hover:bg-accent",
	"data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:inset-ring-3 data-[state=active]:inset-ring-primary-edge data-[state=active]:hover:text-primary-foreground",
	"group-data-[variant=default]/tabs-list:data-[state=active]:shadow-(--glow-primary)",
].join(" ");

/**
 * UI-SPEC "Abas História | Sussurros": the GM, who receives every whisper, follows the story in
 * "História" and reads them all in "Sussurros". It only arranges what the server sent; a player
 * has no bar and gets the feed as it is. `children` draws the feed for one view. The answer a jump
 * left is kept here, above both lists (Phase 2.1 UI-SPEC "Voltar para a resposta").
 */
export function StoryTabs({
	tableId,
	children,
}: {
	tableId: string;
	children: (feed: FeedViewProps) => ReactNode;
}) {
	const dispatch = useAppDispatch();
	const isGm = useAppSelector(
		({ table }) => table.seats.find((seat) => seat.id === table.mySeatId)?.role === "gm",
	);
	const tab = useAppSelector((state) => state.composer.storyTabByTable[tableId] ?? "story");
	/** The message the tab being opened goes to ("Ver", or a jump), until its list reaches it. */
	const [jumpTo, setJumpTo] = useWhileOpen<number>("story");
	/** The answer a jump left ("Voltar para a resposta"), and the tab it was in. */
	const [left, setLeft] = useWhileOpen<{ answer: number; tab: StoryTab }>("story");
	const { unseen, markSeen } = useSeenWhispers();

	const choose = useCallback(
		(chosen: StoryTab) => dispatch(storyTabChosen({ tableId, tab: chosen })),
		[dispatch, tableId],
	);
	const viewWhisper = useCallback(
		(seq: number) => {
			setLeft(null);
			setJumpTo(seq);
			choose("whispers");
		},
		[choose, setLeft, setJumpTo],
	);
	const leave = (answer: number | null) => setLeft(answer === null ? null : { answer, tab });
	const openOtherTab = (seq: number, from: number | null) => {
		leave(from);
		setJumpTo(seq);
		choose(tab === "story" ? "whispers" : "story");
	};
	const wayBack: WayBack = {
		// While the other tab opens nothing is in its place yet, so no answer counts as in sight.
		answer: jumpTo === null ? (left?.answer ?? null) : null,
		leave,
		elsewhere: left !== null && left.tab !== tab,
		otherTab: isGm ? openOtherTab : undefined,
	};

	if (!isGm) return children({ view: "all", wayBack });

	return (
		<Tabs
			value={tab}
			onValueChange={(value) => {
				setLeft(null);
				setJumpTo(null);
				choose(value as StoryTab);
			}}
			className="min-h-0 flex-1 gap-0"
		>
			<div className="flex h-12 shrink-0">
				<div className="mx-auto flex h-full w-full max-w-[720px] items-center px-4">
					<TabsList className="gap-2 bg-transparent p-0">
						<TabsTrigger value="story" className={TRIGGER}>
							{strings.whisper.storyTab}
						</TabsTrigger>
						<TabsTrigger
							value="whispers"
							aria-label={unseen > 0 ? strings.whisper.unseenLabel(unseen) : undefined}
							className={TRIGGER}
						>
							{strings.whisper.whispersTab}
							{/* Neutral, not the accent: these are not for the GM and ask for nothing. */}
							{unseen > 0 && (
								<span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-secondary px-1.5 text-sm font-semibold text-foreground">
									{strings.whisper.unseenPill(unseen)}
								</span>
							)}
						</TabsTrigger>
					</TabsList>
				</div>
				{/*
				 * As wide as the scrollbar the feed reserves (FeedList), so the tabs start where the
				 * messages do (G-02.2-8e). A `scrollbar-gutter` here would cut the glow.
				 */}
				<div aria-hidden="true" className="invisible h-0 shrink-0 overflow-y-scroll" />
			</div>
			<TabsContent value="story" className="flex min-h-0 flex-col">
				{children({
					view: "story",
					onViewWhisper: viewWhisper,
					jumpTo,
					onJumped: () => setJumpTo(null),
					wayBack,
				})}
			</TabsContent>
			<TabsContent value="whispers" className="flex min-h-0 flex-col">
				{children({
					view: "whispers",
					jumpTo,
					onJumped: () => {
						// Reached from "História": seen, even when the end of the list is further down.
						if (jumpTo !== null) markSeen({ seqs: [jumpTo] });
						setJumpTo(null);
					},
					onSeen: markSeen,
					wayBack,
				})}
			</TabsContent>
		</Tabs>
	);
}
