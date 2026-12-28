import {
	catchUpPageSchema,
	PROTOCOL_VERSION,
	quotedMessages,
	visibleTo,
	wireEvent,
	type CatchUpPage,
	type Chapter,
	type Seat,
	type ServerMessage,
	type Snapshot,
	type StoredEvent,
	type Viewer,
} from "@rpg/core";
import {
	makeCatchUpPage,
	makeChapter,
	makeEvent,
	makeSeatList,
	makeSnapshot,
	toStored,
	type EventInput,
} from "./fixtures";

/** What a socket gets when something is written, in the order the room sends it. */
export type Push = Extract<ServerMessage, { type: "events" | "chapters" }>;

/**
 * One log with the two ways it reaches a seat (FEED-08): `pushes`, what an open socket got, and
 * `catchUp`, the pages a client that dropped asks for, `pageSize` rows looked at in each. Both
 * leave out what the seat may not see and quote what an answer is about, with the same core rules as
 * the server, and a list of sessions goes out before its events.
 */
export function fakeRoom({
	seats,
	viewer,
	pageSize,
}: {
	seats: Seat[];
	viewer: Viewer;
	pageSize: number;
}) {
	const log: StoredEvent[] = [];
	const pushes: Push[] = [];
	let chapters: Chapter[] = [];
	let revision = 0;
	const headSeq = () => log.at(-1)?.seq ?? 0;
	const visible = (events: StoredEvent[]) =>
		events
			.filter((event) => visibleTo(event, viewer))
			.map((event) => wireEvent(event, quotedMessages(log), viewer));
	const list = () => ({ revision, items: chapters });

	function push(events: StoredEvent[], withChapters = false): void {
		if (withChapters) pushes.push({ v: PROTOCOL_VERSION, type: "chapters", chapters: list() });
		const seen = visible(events);
		if (seen.length > 0) pushes.push({ v: PROTOCOL_VERSION, type: "events", events: seen });
	}
	function append(event: EventInput, replyTo: number | null = null): StoredEvent {
		const seq = headSeq() + 1;
		const written = toStored(
			makeEvent({ seq, chapterNumber: null, createdAt: Date.now(), ...event }),
			replyTo,
		);
		log.push(written);
		return written;
	}
	/** Changes the sessions; the lines it wrote come after the list. */
	function changeChapters(items: Chapter[], lines: EventInput[]): void {
		chapters = items;
		revision += 1;
		push(
			lines.map((line) => append(line)),
			true,
		);
	}
	const last = () => chapters.at(-1)!;
	const replaceLast = (change: Partial<Chapter>) => [
		...chapters.slice(0, -1),
		{ ...last(), ...change },
	];

	return {
		pushes,
		headSeq,
		/** A message, in the open session unless told otherwise; `replyTo` is what it answers. */
		say(event: EventInput, replyTo: number | null = null): StoredEvent {
			const written = append({ chapterNumber: last().number, ...event }, replyTo);
			push([written]);
			return written;
		},
		edit(original: StoredEvent, body: string): void {
			push([
				append({
					...original,
					type: "message.edited",
					body,
					targetSeq: original.seq,
					seq: headSeq() + 1,
				}),
			]);
		},
		/** Opens the next session, closing the open one. */
		openChapter(): void {
			const open = chapters.length > 0 && last().closedAt === null ? last().number : null;
			const number = chapters.length + 1;
			changeChapters(
				[
					...(open === null ? chapters : replaceLast({ closedAt: Date.now() })),
					makeChapter({ number, openedAt: Date.now() }),
				],
				[
					...(open === null ? [] : [{ type: "chapter.closed" as const, chapterNumber: open }]),
					{ type: "chapter.opened", chapterNumber: number },
				],
			);
		},
		closeChapter(): void {
			const { number } = last();
			changeChapters(replaceLast({ closedAt: Date.now() }), [
				{ type: "chapter.closed", chapterNumber: number },
			]);
		},
		reopenChapter(): void {
			const { number } = last();
			changeChapters(replaceLast({ closedAt: null }), [
				{ type: "chapter.reopened", chapterNumber: number },
			]);
		},
		/** No event, like the server: only the list says it. */
		renameChapter(title: string): void {
			changeChapters(replaceLast({ title }), []);
		},
		snapshot(): Snapshot {
			return makeSnapshot({
				mySeatId: viewer.id,
				seats: makeSeatList(seats),
				chapters: list(),
				events: visible(log),
				headSeq: headSeq(),
			});
		},
		catchUp(after: number): CatchUpPage {
			const rows = log.filter((event) => event.seq > after).slice(0, pageSize);
			return catchUpPageSchema.parse(
				makeCatchUpPage({
					events: visible(rows),
					scannedThrough: rows.at(-1)?.seq ?? headSeq(),
					headSeq: headSeq(),
					mySeatId: viewer.id,
					seats: makeSeatList(seats),
					chapters: list(),
				}),
			);
		},
	};
}

export type FakeRoom = ReturnType<typeof fakeRoom>;

/**
 * What happens at a table while Ana is away: messages, a whisper to her and one she must not know
 * about, edits of messages from before and from during the drop, a title and a closing. It ends
 * with the session reopened, or with the next one open, and one last message for everybody.
 */
export function playWhileAway(room: FakeRoom, before: StoredEvent[], ending: "reopened" | "next") {
	const [story, , conversation] = before;
	const ooc = { type: "ooc" as const, chapterNumber: null };
	const whisper = (to: string) => ({ kind: "whisper" as const, to: [to] });
	room.say({ seatId: "gm", body: "O vento para." });
	room.edit(story!, "A porta bate.");
	const secret = room.say({ seatId: "gm", body: "Só você ouve.", audience: whisper("ana") });
	const hidden = room.say({
		type: "speech",
		seatId: "bia",
		body: "psiu",
		audience: whisper("caio"),
	});
	const said = room.say({ type: "speech", seatId: "bia", body: "Oi?" });
	room.edit(secret, "Só você escuta.");
	room.edit(hidden, "psiu!");
	room.edit(said, "Olá?");
	room.renameChapter("O porão");
	const talk = room.say({ ...ooc, seatId: "bia", body: "Caiu a net da Ana" });
	room.edit(said, "Olá!");
	room.edit(conversation!, "Vamos começar?");
	room.closeChapter();
	if (ending === "reopened") room.reopenChapter();
	else room.openChapter();
	room.say({ seatId: "gm", body: "Amanhece." });
	room.edit(talk, "A Ana caiu");
}

/** The table before the drop, with one message of each window to be edited later. */
export function playBefore(room: FakeRoom): StoredEvent[] {
	room.openChapter();
	return [
		room.say({ seatId: "gm", body: "A porta range." }),
		room.say({ type: "action", seatId: "ana", body: "Abro a porta." }),
		room.say({ type: "ooc", seatId: "gm", body: "Vamos?", chapterNumber: null }),
	];
}

export const AWAY_SEATS: Seat[] = [
	{ id: "gm", role: "gm", kind: "human", displayName: "Bea", joinedAt: 1, status: "active" },
	...["ana", "bia", "caio"].map((id, i): Seat => ({
		id,
		role: "player",
		kind: "human",
		displayName: id[0]!.toUpperCase() + id.slice(1),
		joinedAt: i + 2,
		status: "active",
	})),
];
