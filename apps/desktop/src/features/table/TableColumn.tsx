import { cn } from "cn";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConversationName } from "@/features/conversation/ConversationName";
import { ConversationPanel } from "@/features/conversation/ConversationPanel";
import { UnreadPill } from "@/features/conversation/UnreadPill";
import { countOnline } from "@/features/participants/order";
import { ParticipantsPanel } from "@/features/participants/ParticipantsPanel";
import { TAB_TRIGGER } from "@/lib/tabTrigger";
import { tabChosen, type TableTab } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { conversationUnreadLabel } from "@/store/tableSlice";
import { strings } from "@/strings";

/**
 * Phase 2 D-06: the column beside the story, with the Conversa first and the participants
 * second. The last tab is remembered per table while the app is open. Each panel scrolls alone.
 * `inSheet` leaves the corner of the tab row free for the Sheet's close button.
 */
export function TableColumn({ tableId, inSheet = false }: { tableId: string; inSheet?: boolean }) {
	const dispatch = useAppDispatch();
	const tab = useAppSelector((state) => state.composer.tabByTable[tableId] ?? "conversation");
	const onlineCount = useAppSelector(({ table }) => countOnline(table.seats, table.online));
	const unread = useAppSelector(({ table }) => conversationUnreadLabel(table));

	return (
		<Tabs
			value={tab}
			onValueChange={(value) => dispatch(tabChosen({ tableId, tab: value as TableTab }))}
			className="h-full min-h-0 gap-0"
		>
			<TabsList
				variant="line"
				className={cn(
					"w-full shrink-0 gap-0 border-b border-sidebar-border p-0 group-data-[orientation=horizontal]/tabs:h-12",
					inSheet && "pr-12",
				)}
			>
				<TabsTrigger
					value="conversation"
					aria-label={
						unread ? strings.conversation.nameWithUnread(unread) : strings.conversation.name
					}
					className={TAB_TRIGGER}
				>
					<ConversationName />
					{unread && <UnreadPill label={unread} />}
				</TabsTrigger>
				<TabsTrigger value="participants" className={TAB_TRIGGER}>
					{strings.participants.tab(onlineCount)}
				</TabsTrigger>
			</TabsList>
			<TabsContent value="conversation" className="flex min-h-0 flex-col">
				<ConversationPanel tableId={tableId} />
			</TabsContent>
			<TabsContent value="participants" className="min-h-0 overflow-y-auto p-4">
				<ParticipantsPanel />
			</TabsContent>
		</Tabs>
	);
}
