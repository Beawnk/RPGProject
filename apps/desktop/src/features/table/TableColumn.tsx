import { cn } from "cn";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConversationName } from "@/features/conversation/ConversationName";
import { ConversationPanel } from "@/features/conversation/ConversationPanel";
import { UnreadPill } from "@/features/conversation/UnreadPill";
import { useConversationUnread } from "@/features/conversation/useConversationRead";
import { countOnline } from "@/features/participants/order";
import { ParticipantsPanel } from "@/features/participants/ParticipantsPanel";
import { TAB_TRIGGER } from "@/lib/tabTrigger";
import { tabChosen, type TableTab } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";

/**
 * The pill has 4px of room on every side (G-02.2-8c): from the frame, from the end of the bar and
 * from the limit between the two tabs. Beside the story the frame takes the first 6px at the top
 * and at the sides; in the Sheet there is only one at the left, of which 2px are inside the tab.
 * The trigger's 1px border is discounted. The text is centered in the pill, and the tighter
 * letters keep both labels inside 320px.
 */
const TRIGGER = `${TAB_TRIGGER} pb-1 tracking-(--tracking-tab) group-data-[orientation=horizontal]/tabs:after:bottom-[3px] group-data-[orientation=horizontal]/tabs:after:h-auto`;

const FIRST = `${TRIGGER} pr-1 group-data-[orientation=horizontal]/tabs:after:right-[3px]`;
const LAST = `${TRIGGER} pl-1 group-data-[orientation=horizontal]/tabs:after:left-[3px]`;

const COLUMN = {
	first: `${FIRST} pt-2.5 pl-2.5 group-data-[orientation=horizontal]/tabs:after:top-[9px] group-data-[orientation=horizontal]/tabs:after:left-[9px]`,
	last: `${LAST} pt-2.5 pr-2.5 group-data-[orientation=horizontal]/tabs:after:top-[9px] group-data-[orientation=horizontal]/tabs:after:right-[9px]`,
};
const SHEET = {
	first: `${FIRST} pt-1 pl-1.5 group-data-[orientation=horizontal]/tabs:after:top-[3px] group-data-[orientation=horizontal]/tabs:after:left-[5px]`,
	last: `${LAST} pt-1 pr-1 group-data-[orientation=horizontal]/tabs:after:top-[3px] group-data-[orientation=horizontal]/tabs:after:right-[3px]`,
};

/**
 * Phase 2 D-06: the column beside the story, with the Conversa first and the participants
 * second. The last tab is remembered per table while the app is open. Each panel scrolls alone.
 * `shown` says whether the column is on the screen (the Conversa is only read when it is).
 * `inSheet` leaves the corner of the tab row free for the Sheet's close button.
 */
export function TableColumn({
	tableId,
	shown,
	inSheet = false,
}: {
	tableId: string;
	shown: boolean;
	inSheet?: boolean;
}) {
	const dispatch = useAppDispatch();
	const tab = useAppSelector((state) => state.composer.tabByTable[tableId] ?? "conversation");
	const onlineCount = useAppSelector(({ table }) => countOnline(table.seats, table.online));
	const unread = useConversationUnread(tableId);
	const trigger = inSheet ? SHEET : COLUMN;

	return (
		<Tabs
			value={tab}
			onValueChange={(value) => dispatch(tabChosen({ tableId, tab: value as TableTab }))}
			className="h-full min-h-0 gap-0"
		>
			<TabsList
				variant="line"
				className={cn(
					"w-full shrink-0 gap-0 border-b border-transparent p-0 group-data-[orientation=horizontal]/tabs:h-12",
					inSheet && "pr-12",
				)}
			>
				<TabsTrigger
					value="conversation"
					aria-label={strings.conversation.accessibleName(unread)}
					className={trigger.first}
				>
					<ConversationName />
					{unread && <UnreadPill label={unread} />}
				</TabsTrigger>
				<TabsTrigger value="participants" className={trigger.last}>
					{strings.participants.tab(onlineCount)}
				</TabsTrigger>
			</TabsList>
			<TabsContent value="conversation" className="flex min-h-0 flex-col">
				<ConversationPanel tableId={tableId} shown={shown} />
			</TabsContent>
			<TabsContent value="participants" className="min-h-0 overflow-y-auto p-4">
				<ParticipantsPanel />
			</TabsContent>
		</Tabs>
	);
}
