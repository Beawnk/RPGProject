import { replyParticipants, type Seat } from "@rpg/core";
import type { DraftReply, ReplyInProgress } from "@/store/composerSlice";

/*
 * What starting and cancelling an answer do to a composer and to its "Para:" (FEED-11, Phase 2.1
 * UI-SPEC "Ao escolher Responder" and "Cancelar"), as pure functions: the slice only stores what
 * they say. None of them turns a written whisper into a message for the table: that takes a click
 * of the person (T-02.1-07-03).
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
	/** The seats the notice about new readers names (Draft.warned). */
	warned: string[];
	/** Whether there is written text, a removed block that can come back included (hasWrittenText). */
	written: boolean;
}

/**
 * Phase 2.1 UI-SPEC "Aviso de destino" (author E, T-02.1-07-04): who gets what is already written
 * only because "Para:" becomes `to`: the names already said that stay in it, and who enters now.
 * Nobody coming from "Todos", since everybody would have got it, and never the GM, who reads every
 * whisper.
 */
export function newReaders(
	{ recipients, warned, written }: ReplyDraft,
	to: readonly string[],
	seats: readonly Seat[],
): string[] {
	if (!written || recipients.length === 0) return [];
	const gm = seats.find((seat) => seat.role === "gm")?.id;
	return to.filter((id) => warned.includes(id) || (id !== gm && !recipients.includes(id)));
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
		...now,
		recipients: people,
		reply: { ...chosen, before: now.reply?.before ?? now.recipients },
		warned: newReaders(now, people, seats),
	};
}

/**
 * The X and Esc. After a whisper, "Para:" keeps its people while anything is written, because the
 * text may be a secret, and goes back to what it was only with nothing written.
 */
export function cancelReply(now: ReplyDraft): ReplyDraft {
	const before = now.reply?.before ?? null;
	const cancelled = { ...now, reply: null };
	return before === null || now.written ? cancelled : { ...cancelled, recipients: before };
}
