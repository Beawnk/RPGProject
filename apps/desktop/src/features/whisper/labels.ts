import { replyParticipants, type Seat, type TableEvent } from "@rpg/core";
import { nameListParts } from "@/lib/format";
import { strings } from "@/strings";

const s = strings.whisper;

/**
 * A sentence with people in it. Names are kept apart from the text so the screen can isolate
 * each one in a `bdi` (IN-01); `partsText` gives the plain sentence.
 */
export type TextPart = string | { name: string };

export function partsText(parts: readonly TextPart[]): string {
	return parts.map((part) => (typeof part === "string" ? part : part.name)).join("");
}

/** GM first, then the players by name (pt-BR collation), as in the participants list (D-15). */
function bySeatOrder(a: Seat, b: Seat): number {
	if (a.role !== b.role) return a.role === "gm" ? -1 : 1;
	return a.displayName.localeCompare(b.displayName, "pt-BR", { sensitivity: "base" });
}

/** Phase 2 D-01: who I can whisper to, which is every other person at the table right now. */
export function recipientOptions(seats: readonly Seat[], mySeatId: string | null): Seat[] {
	return seats.filter((seat) => seat.status === "active" && seat.id !== mySeatId).sort(bySeatOrder);
}

/** Where a message goes, from what the person chose and who is at the table now. */
export type Destination =
	| { kind: "table" }
	/** `to` keeps the order of the choice (the button shows the first one's name). */
	| { kind: "whisper"; to: string[] }
	/** Everybody chosen left. Nothing can be sent until the person chooses again. */
	| { kind: "blocked"; missing: string[] };

const nameOf = (seats: readonly Seat[], id: string): string =>
	seats.find((seat) => seat.id === id)?.displayName ?? strings.feed.unknownAuthor;

/**
 * FEED-04, D-23: only an empty choice means the whole table. A choice whose people all left is
 * `blocked`, never the table: a secret must not become public because somebody went away. Who
 * left while others stay is just taken out.
 */
export function resolveRecipients(
	selected: readonly string[],
	seats: readonly Seat[],
	mySeatId: string | null,
): Destination {
	if (selected.length === 0) return { kind: "table" };
	const available = new Set(recipientOptions(seats, mySeatId).map((seat) => seat.id));
	const to = selected.filter((id) => available.has(id));
	if (to.length > 0) return { kind: "whisper", to };
	return { kind: "blocked", missing: selected.map((id) => nameOf(seats, id)) };
}

/**
 * Phase 2.1 D-10: where the answer to a whisper goes: the people of the core rule, which the room
 * checks, and nobody else. With all of them gone it is `blocked`, never the table; `selected` is who
 * the answer went to when it started, for their names.
 */
export function resolveReply(
	original: Pick<TableEvent, "seatId" | "audience">,
	selected: readonly string[],
	seats: readonly Seat[],
	mySeatId: string | null,
): Destination {
	const to = mySeatId === null ? [] : (replyParticipants(original, seats, mySeatId) ?? []);
	if (to.length > 0) return { kind: "whisper", to };
	return { kind: "blocked", missing: seatNames(selected, seats) };
}

/** Names of the seats, in the order given. */
export function seatNames(ids: readonly string[], seats: readonly Seat[]): string[] {
	return ids.map((id) => nameOf(seats, id));
}

/**
 * The "Para:" button: "Para: Todos", "Para: Marina", "Para: Marina e Bia", and from three people
 * on "Para: Marina" + " +2". `more` is apart so a long name can be cut without hiding the count.
 */
export function recipientButtonLabel(names: readonly string[]): {
	who: TextPart[];
	more: string;
} {
	if (names.length === 0) return { who: [s.toPrefix, s.everyone], more: "" };
	if (names.length <= 2) return { who: [s.toPrefix, ...nameListParts(names)], more: "" };
	return { who: [s.toPrefix, { name: names[0]! }], more: s.more(names.length - 1) };
}

/** Who reads this whisper, in short (the names are in the button). D-01: always says the GM. */
export function whisperHint(
	to: readonly string[],
	seats: readonly Seat[],
	mySeatId: string | null,
): string {
	const roleOf = (id: string | null) => seats.find((seat) => seat.id === id)?.role;
	if (roleOf(mySeatId) === "gm") return s.hintGm;
	return to.every((id) => roleOf(id) === "gm") ? s.hintOnlyGm : s.hintPlayer;
}

/**
 * The same line in the answer to a whisper (Phase 2.1 UI-SPEC '"Para:" travado'). From three people
 * on the button shows one name and opens nothing, so everybody is written here. For a player the GM
 * is the last of the list, chosen or not.
 */
export function replyHint(
	to: readonly string[],
	seats: readonly Seat[],
	mySeatId: string | null,
): TextPart[] {
	const isGm = (id: string | null) => seats.find((seat) => seat.id === id)?.role === "gm";
	const players = to.filter((id) => !isGm(id));
	const gm = isGm(mySeatId) ? undefined : s.theGm;
	if (to.length >= 3) {
		const names = nameListParts(seatNames(players, seats), undefined, gm);
		return [s.replyHintFor, ...names, s.replyHintSee];
	}
	if (gm === undefined) return [s.replyHintGm];
	return [players.length === 0 ? s.replyHintOnlyGm : s.replyHintPlayer];
}

type WhisperReading = {
	event: Pick<TableEvent, "seatId" | "audience">;
	seats: readonly Seat[];
	mySeatId: string | null;
};

/**
 * D-02: from whom and to whom, always with everybody listed, as the reader sees it: "Seu
 * sussurro para Marina", "Sussurro de Lucas para você e Bia", or, for a GM who was not chosen,
 * "Sussurro de Lucas para Marina".
 */
export function whisperSentence({ event, seats, mySeatId }: WhisperReading): TextPart[] {
	const to = event.audience.kind === "whisper" ? event.audience.to : [];
	const others = to
		.filter((id) => id !== mySeatId)
		.map((id) => seats.find((seat) => seat.id === id))
		.sort((a, b) => (a && b ? bySeatOrder(a, b) : a ? -1 : b ? 1 : 0))
		.map((seat) => seat?.displayName ?? strings.feed.unknownAuthor);
	if (event.seatId === mySeatId) return [s.mine, ...nameListParts(others)];
	const readers =
		mySeatId !== null && to.includes(mySeatId)
			? nameListParts(others, s.you)
			: nameListParts(others);
	return [s.from, { name: nameOf(seats, event.seatId) }, s.fromTo, ...readers];
}
