import {
	canReplyTo,
	channelOf,
	excerptOf,
	openChapterOf,
	replyParticipants,
	type Channel,
	type CurrentEvent,
} from "@rpg/core";
import { COMPOSER_IDS } from "@/features/composer/ids";
import { replyCancelled, replyStarted, type DraftReply } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

/** What a draft keeps of the message it answers: enough to go on without its window. */
function draftReplyTo(event: CurrentEvent): DraftReply {
	const { seq, seatId, audience, chapterNumber } = event;
	return {
		original: { seq, seatId, audience, chapterNumber },
		excerpt: excerptOf(event.blocks),
		textSeq: event.latestEditSeq ?? seq,
	};
}

/**
 * FEED-11: the answer in progress in one composer. It lives in its draft, so it lasts as long as
 * the text does. Starting and cancelling leave the text as it is and put the focus in the box
 * (Phase 2.1 UI-SPEC "Ao escolher Responder").
 */
export function useReply(tableId: string, channel: Channel) {
	const dispatch = useAppDispatch();
	const reply = useAppSelector((state) => state.composer.drafts[tableId]?.[channel]?.reply ?? null);
	/** Nothing about the answer changes then (composerSlice): the controls only say so. */
	const sending = useAppSelector(
		(state) => state.composer.drafts[tableId]?.[channel]?.sendState === "sending",
	);
	const { seats, mySeatId } = useAppSelector((state) => state.table);
	const focusBox = () => document.getElementById(COMPOSER_IDS[channel])?.focus();
	return {
		reply,
		sending,
		start: (event: CurrentEvent) => {
			if (sending || mySeatId === null) return;
			dispatch(
				replyStarted({ tableId, channel, reply: draftReplyTo(event), reader: { seats, mySeatId } }),
			);
			focusBox();
		},
		cancel: () => {
			dispatch(replyCancelled({ tableId, channel }));
			focusBox();
		},
	};
}

/**
 * Whether this seat can answer the message from where it is drawn (Phase 2.1 D-08, D-09), by the
 * rule the server applies: a message of the open session, or of the Conversa, and, for a whisper,
 * with somebody of it still at the table.
 */
export function useCanReply(event: CurrentEvent): boolean {
	const { mySeatId, seats, feed } = useAppSelector((state) => state.table);
	const place = channelOf(event) === "story" ? openChapterOf(feed.chapters)?.number : null;
	if (mySeatId === null || place === undefined) return false;
	return canReplyTo(event, place) && replyParticipants(event, seats, mySeatId)?.length !== 0;
}
