import {
	canReplyTo,
	channelOf,
	editRefusal,
	openChapterOf,
	replyParticipants,
	type Chapter,
	type CurrentEvent,
	type Seat,
} from "@rpg/core";
import { useAppSelector } from "@/store/hooks";

export type MessageOption = "reply" | "copy" | "edit";

/**
 * What this seat can do with one message now, in the order of Phase 2.1 UI-SPEC "Opções da
 * mensagem": answer it, copy its text, edit it. The header of the mouse and the menu of a held
 * message read this one list, so they never disagree. Both rules are the ones the server applies
 * (core). The copy only goes along with the others: a message with no option keeps the browser's
 * own text selection.
 */
export function messageOptions({
	event,
	seats,
	mySeatId,
	chapters,
	viewedChapter,
}: {
	event: CurrentEvent;
	seats: readonly Seat[];
	mySeatId: string | null;
	chapters: readonly Chapter[];
	/** The session on screen: in the story only the open one takes an answer (D-09). */
	viewedChapter: number | null;
}): MessageOption[] {
	if (mySeatId === null) return [];
	const place = channelOf(event) === "story" ? openChapterOf(chapters)?.number : null;
	const reply =
		place !== undefined &&
		(place === null || place === viewedChapter) &&
		canReplyTo(event, place) &&
		// Somebody of a whisper has to be still at the table.
		replyParticipants(event, seats, mySeatId)?.length !== 0;
	const edit = editRefusal({ original: event, seatId: mySeatId, chapters }) === null;
	const options: MessageOption[] = [];
	if (reply) options.push("reply");
	if (reply || edit) options.push("copy");
	if (edit) options.push("edit");
	return options;
}

/** The options of a message of the table on screen. */
export function useMessageOptions(event: CurrentEvent): MessageOption[] {
	const mySeatId = useAppSelector((state) => state.table.mySeatId);
	const seats = useAppSelector((state) => state.table.seats);
	const chapters = useAppSelector((state) => state.table.feed.chapters);
	const viewedChapter = useAppSelector((state) => state.table.feed.viewedChapter);
	return messageOptions({ event, seats, mySeatId, chapters, viewedChapter });
}
