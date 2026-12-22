import { cn } from "cn";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConversationName } from "@/features/conversation/ConversationName";
import { ConversationPanel } from "@/features/conversation/ConversationPanel";
import { countOnline } from "@/features/participants/order";
import { ParticipantsPanel } from "@/features/participants/ParticipantsPanel";
import { tabChosen, type TableTab } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";

/** Selected: foreground with a 2px bottom rule, never the accent (UI-SPEC "Coluna da mesa"). */
const TRIGGER =
	"h-full gap-1 rounded-none text-muted-foreground focus-visible:ring-inset data-[state=active]:text-foreground group-data-[orientation=horizontal]/tabs:after:bottom-0";

/**
 * Phase 2 D-06: the column beside the story, with the Conversa first and the participants
 * second. The last tab is remembered per table while the app is open. Each panel scrolls alone.
 * `inSheet` leaves the corner of the tab row free for the Sheet's close button.
 */
export function TableColumn({ tableId, inSheet = false }: { tableId: string; inSheet?: boolean }) {
	const dispatch = useAppDispatch();
	const tab = useAppSelector((state) => state.composer.tabByTable[tableId] ?? "conversation");
	const onlineCount = useAppSelector(({ table }) => countOnline(table.seats, table.online));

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
					aria-label={strings.conversation.name}
					className={TRIGGER}
				>
					<ConversationName />
				</TabsTrigger>
				<TabsTrigger value="participants" className={TRIGGER}>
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
