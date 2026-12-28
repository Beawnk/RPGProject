import { replyParticipants, type Seat } from "@rpg/core";
import type { DraftReply, ReplyInProgress } from "@/store/composerSlice";

/*
 * What starting an answer does to the draft and to its "Para:" (FEED-11, Phase 2.1 UI-SPEC "Ao
 * escolher Responder"), as pure functions: the slice only stores what they say. None of them ever
 * turns a whisper into a message for the table: that takes a click of the person (T-02.1-07-03).
 */

/** Who is writing, and who is at the table. */
export interface ReplyReader {
	seats: readonly Seat[];
	mySeatId: string;
}

/** The part of a composer an answer changes. */
export interface ReplyDraft {
	/** The seats chosen in "Para:"; empty is the whole table. */
	recipients: string[];
	reply: ReplyInProgress | null;
}

/**
 * "Responder". A whisper takes "Para:" to who is in it, and what was chosen before the first of a
 * run of whispers is kept, to be given back. A public message leaves "Para:" as it is and drops
 * what was kept. With nobody of the whisper left there is nobody to answer, and nothing changes.
 */
export function startReply(
	now: ReplyDraft,
	chosen: DraftReply,
	{ seats, mySeatId }: ReplyReader,
): ReplyDraft {
	const people = replyParticipants(chosen.original, seats, mySeatId);
	if (people === null) return { ...now, reply: { ...chosen, before: null } };
	if (people.length === 0) return now;
	return {
		recipients: people,
		reply: { ...chosen, before: now.reply?.before ?? now.recipients },
	};
}
