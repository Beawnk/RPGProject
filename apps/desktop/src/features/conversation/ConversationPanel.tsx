import { useMemo, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsEditingIn } from "@/features/edit/editing";
import { FloatingButton } from "@/features/feed/FloatingButton";
import { PageEdge } from "@/features/feed/PageEdge";
import { buildFeedRows, hasConversationMessages, rowAuthor } from "@/features/feed/rows";
import { useFeedPaging } from "@/features/feed/useFeedPaging";
import { TurnContext, useTurnList } from "@/features/feed/messageTurn";
import { useFeedScroll } from "@/features/feed/useFeedScroll";
import { useMessageJump, useWhileOpen } from "@/features/feed/useMessageJump";
import { useNow } from "@/features/feed/useNow";
import { createListJump, JumpContext } from "@/features/reply/jumpContext";
import { useAppSelector } from "@/store/hooks";
import { listOpening } from "@/store/tableSlice";
import { strings } from "@/strings";
import { ConversationComposer } from "./ConversationComposer";
import { ConversationRows } from "./ConversationRows";
import { useConversationRead } from "./useConversationRead";

const s = strings.conversation;

/**
 * FEED-03, Phase 2 D-05: the table's chat outside the story, with its own scroll and composer.
 * It has no sessions, so no session lines either (D-08): its beginning is who created the table.
 * `shown` is false while it is mounted in a Sheet that is closed or closing: nothing is read then.
 */
export function ConversationPanel({ tableId, shown }: { tableId: string; shown: boolean }) {
	const { seats, mySeatId, feed } = useAppSelector((state) => state.table);
	const opening = useAppSelector((state) => listOpening(state.table, "conversation"));
	const { conversation } = feed;
	const now = useNow();
	const rows = useMemo(
		() => (conversation ? buildFeedRows(conversation, null, seats, now) : []),
		[conversation, seats, now],
	);
	const last = rows.at(-1);
	const [answer, leave] = useWhileOpen<number>("conversation");
	const [list] = useState(createListJump);
	const scroll = useFeedScroll({
		lastRowKey: last?.key ?? null,
		ownLast: last !== undefined && rowAuthor(last) === mySeatId,
		opening,
		editing: useIsEditingIn(rows),
		canReturn: answer !== null,
		onReaderScroll: list.stop,
	});
	const { scrollerRef, button, atBottom, placeAt, landAt, resumeGlide, scrollerProps } = scroll;
	useConversationRead({ tableId, shown, atBottom });
	const paging = useFeedPaging({ scrollerRef, channel: "conversation", placeAt, resumeGlide });
	const { turn, onFocus, onKeyDown } = useTurnList(scrollerRef);
	const jump = useMessageJump({
		scrollerRef,
		channel: "conversation",
		list,
		wayBack: { answer, leave },
		landAt,
		readAnchorAgain: paging.readAnchorAgain,
	});

	function goToEnd() {
		list.stop();
		scroll.jumpToEnd();
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="relative min-h-0 flex-1">
				<div
					ref={scrollerRef}
					role="log"
					aria-live="polite"
					aria-label={s.listLabel}
					tabIndex={0}
					{...scrollerProps}
					onFocus={onFocus}
					onKeyDown={onKeyDown}
					onScroll={() => {
						scrollerProps.onScroll();
						paging.handleScroll();
						jump.noticeAnswer();
					}}
					// overflow-anchor off: useFeedPaging keeps the position, and the browser would move it again.
					className="h-full overflow-y-auto -outline-offset-2 [overflow-anchor:none]"
				>
					<div className="flex flex-col gap-2 p-4">
						{conversation === null && <ConversationSkeleton />}
						<PageEdge direction="older" status={paging.older} onRetry={paging.retryOlder} />
						<TurnContext value={turn}>
							<JumpContext value={list}>
								<ConversationRows rows={rows} target={jump.target} lit={jump.lit} />
							</JumpContext>
						</TurnContext>
						{conversation && !hasConversationMessages(conversation) && (
							<section className="flex flex-col items-center gap-4 py-12 text-center">
								<h2 className="text-xl font-semibold">{s.emptyTitle}</h2>
								<p className="text-muted-foreground">{s.emptyBody}</p>
							</section>
						)}
					</div>
				</div>
				{button && (
					<FloatingButton
						face={button}
						listRef={scrollerRef}
						onPress={button === "back" ? jump.goBack : goToEnd}
					/>
				)}
			</div>
			<div className="shrink-0 border-t border-transparent p-4">
				<ConversationComposer tableId={tableId} />
			</div>
		</div>
	);
}

/** Two 56px blocks while the table opens (UI-SPEC "Conversa e participantes ao abrir a mesa"). */
function ConversationSkeleton() {
	return (
		<div className="flex flex-col gap-2" data-testid="conversation-skeleton">
			<Skeleton className="h-14 w-full" />
			<Skeleton className="h-14 w-full" />
		</div>
	);
}
