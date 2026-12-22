import { useState, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TAB_TRIGGER } from "@/lib/tabTrigger";
import { storyTabChosen, type StoryTab } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import type { FeedViewProps } from "./FeedList";

const TRIGGER = `${TAB_TRIGGER} px-4`;

/**
 * UI-SPEC "Abas História | Sussurros": the GM, who receives every whisper, follows the story in
 * "História" and reads them all in "Sussurros". It only arranges what the server sent; a player
 * has no bar and gets the feed as it is. `children` draws the feed for one view.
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
	/** The whisper "Ver" asked for, until the list of whispers reaches it. */
	const [jumpTo, setJumpTo] = useState<number | null>(null);

	if (!isGm) return children({ view: "all" });

	const choose = (chosen: StoryTab) => dispatch(storyTabChosen({ tableId, tab: chosen }));

	return (
		<Tabs
			value={tab}
			onValueChange={(value) => {
				setJumpTo(null);
				choose(value as StoryTab);
			}}
			className="min-h-0 flex-1 gap-0"
		>
			<div className="h-12 shrink-0 border-b bg-background">
				<div className="mx-auto flex h-full w-full max-w-[720px] px-4">
					<TabsList
						variant="line"
						className="gap-0 p-0 group-data-[orientation=horizontal]/tabs:h-full"
					>
						<TabsTrigger value="story" className={TRIGGER}>
							{strings.whisper.storyTab}
						</TabsTrigger>
						<TabsTrigger value="whispers" className={TRIGGER}>
							{strings.whisper.whispersTab}
						</TabsTrigger>
					</TabsList>
				</div>
			</div>
			<TabsContent value="story" className="flex min-h-0 flex-col">
				{children({
					view: "story",
					onViewWhisper: (seq) => {
						setJumpTo(seq);
						choose("whispers");
					},
				})}
			</TabsContent>
			<TabsContent value="whispers" className="flex min-h-0 flex-col">
				{children({ view: "whispers", jumpTo, onJumped: () => setJumpTo(null) })}
			</TabsContent>
		</Tabs>
	);
}
