import { describe, expect, it } from "vitest";
import {
	canReplyTo,
	currentExcerpt,
	quotedMessages,
	replyAllowed,
	replyParticipants,
	wireEvent,
	type Audience,
	type FeedPage,
	type Quote,
	type StoredEvent,
	type TableEvent,
	type Viewer,
} from "../src/index";

const table: Audience = { kind: "table" };
const toBia: Audience = { kind: "whisper", to: ["bia"] };

const stored = (seq: number, overrides: Partial<StoredEvent> = {}): StoredEvent => ({
	seq,
	type: "message",
	seatId: "ana",
	blocks: [{ type: "action", text: `e${seq}` }],
	createdAt: 1000 + seq,
	chapterNumber: 1,
	audience: table,
	targetSeq: null,
	replyTo: null,
	...overrides,
});
const storedEdit = (seq: number, targetSeq: number, text: string): StoredEvent =>
	stored(seq, { type: "message.edited", targetSeq, blocks: [{ type: "action", text }] });

const viewers = {
	author: { id: "ana", role: "player" },
	reader: { id: "bia", role: "player" },
	gm: { id: "gm", role: "gm" },
	outsider: { id: "caio", role: "player" },
} satisfies Record<string, Viewer>;

describe("canReplyTo (Phase 2.1 D-09)", () => {
	it("is a message of the same place", () => {
		expect(canReplyTo(stored(1), 1)).toBe(true);
		expect(canReplyTo(stored(1, { chapterNumber: null }), null)).toBe(true);
		expect(canReplyTo(stored(1), 2)).toBe(false);
		expect(canReplyTo(stored(1), null)).toBe(false);
		expect(canReplyTo(stored(1, { chapterNumber: null }), 1)).toBe(false);
	});

	it("is never a line of the system nor an edit", () => {
		expect(canReplyTo(stored(1, { type: "chapter.closed", blocks: [] }), 1)).toBe(false);
		expect(canReplyTo(stored(1, { type: "member.joined", chapterNumber: null }), null)).toBe(false);
		expect(canReplyTo(storedEdit(2, 1, "x"), 1)).toBe(false);
	});
});

const seats = [
	{ id: "gm", status: "active" as const },
	{ id: "ana", status: "active" as const },
	{ id: "bia", status: "active" as const },
	{ id: "caio", status: "active" as const },
	{ id: "old", status: "inactive" as const },
];

describe("replyParticipants (Phase 2.1 D-08, D-10)", () => {
	const people = (seatId: string, to: string[], authorId: string) =>
		replyParticipants({ seatId, audience: { kind: "whisper", to } }, seats, authorId);

	it("is the author first and then the recipients, without the one who answers", () => {
		expect(people("caio", ["bia"], "bia")).toEqual(["caio"]);
		expect(people("caio", ["ana", "bia", "gm"], "bia")).toEqual(["caio", "ana", "gm"]);
	});

	it("a GM who overhears answers everybody in it", () => {
		expect(people("caio", ["ana"], "gm")).toEqual(["caio", "ana"]);
	});

	it("the answer to my own whisper goes to its recipients", () => {
		expect(people("ana", ["bia", "caio"], "ana")).toEqual(["bia", "caio"]);
	});

	it("leaves out who left, down to nobody", () => {
		expect(people("old", ["ana", "bia"], "bia")).toEqual(["ana"]);
		expect(people("ana", ["bia", "old"], "bia")).toEqual(["ana"]);
		expect(people("old", ["bia"], "bia")).toEqual([]);
		expect(people("ana", ["old"], "ana")).toEqual([]);
	});

	it("is null for a public message, which is for whoever the answer chooses", () => {
		expect(replyParticipants(stored(1), seats, "bia")).toBeNull();
	});
});

describe("replyAllowed (FEED-11)", () => {
	const allowed = (
		original: StoredEvent,
		chapterNumber: number | null = 1,
		to: string[] = [],
		authorId = "bia",
	) => replyAllowed({ original, chapterNumber, seats, authorId, to });

	it("takes a public message of the same place", () => {
		expect(allowed(stored(1))).toBe(true);
		expect(allowed(stored(1, { chapterNumber: null }), null)).toBe(true);
		expect(allowed(stored(1), 2)).toBe(false);
		expect(allowed(storedEdit(2, 1, "x"))).toBe(false);
	});

	it("lets the answer to a public message be a whisper", () => {
		expect(allowed(stored(1), 1, ["caio"])).toBe(true);
	});

	it("takes an answer to a whisper with exactly the people of it, in any order", () => {
		const original = stored(1, { audience: { kind: "whisper", to: ["bia", "caio"] } });
		expect(allowed(original, 1, ["ana", "caio"])).toBe(true);
		expect(allowed(original, 1, ["caio", "ana"])).toBe(true);
		for (const to of [[], ["ana"], ["caio"], ["ana", "caio", "gm"], ["ana", "gm"]]) {
			expect(allowed(original, 1, to), JSON.stringify(to)).toBe(false);
		}
		expect(allowed(original, 2, ["ana", "caio"])).toBe(false);
	});

	it("never takes an answer to a whisper with nobody left, not even for the table", () => {
		expect(allowed(stored(1, { seatId: "old", audience: toBia }), 1, [])).toBe(false);
	});
});

describe("wireEvent (Phase 2.1 D-11, T-02.1-06-02, T-02.1-06-03)", () => {
	const answer = stored(9, { seatId: "bia", replyTo: 1 });
	const common = wireEvent(stored(9, { seatId: "bia" }), quotedMessages([]), viewers.outsider);

	it("gives the excerpt of a public message to everybody", () => {
		const quoted = quotedMessages([stored(1)]);
		for (const viewer of Object.values(viewers)) {
			expect(wireEvent(answer, quoted, viewer)).toEqual({
				...common,
				reply: { seq: 1, seatId: "ana", excerpt: "e1", textSeq: 1 },
			});
		}
	});

	it("gives the excerpt of a whisper to its author, its reader and the GM", () => {
		const quoted = quotedMessages([stored(1, { audience: toBia })]);
		for (const viewer of [viewers.author, viewers.reader, viewers.gm]) {
			expect(wireEvent(answer, quoted, viewer).reply?.excerpt, viewer.id).toBe("e1");
		}
	});

	it("gives anybody else the very same bytes as an event that answers nothing", () => {
		const quoted = quotedMessages([stored(1, { audience: toBia })]);
		const hidden = wireEvent(answer, quoted, viewers.outsider);
		expect(JSON.stringify(hidden)).toBe(JSON.stringify(common));
	});

	it("does the same when there is no message to quote", () => {
		for (const rows of [
			[],
			[stored(1, { type: "member.joined", blocks: [] })],
			[storedEdit(1, 0, "x")],
		]) {
			const event = wireEvent(answer, quotedMessages(rows), viewers.gm);
			expect(JSON.stringify(event)).toBe(JSON.stringify(common));
		}
	});

	it("never lets the bare reference out", () => {
		for (const event of [answer, stored(9)]) {
			expect(wireEvent(event, quotedMessages([stored(1)]), viewers.gm)).not.toHaveProperty(
				"replyTo",
			);
		}
	});

	it("quotes the newest edit, and says which event wrote it", () => {
		const quoted = quotedMessages([storedEdit(7, 1, "novo"), stored(1), storedEdit(5, 1, "velho")]);
		expect(wireEvent(answer, quoted, viewers.reader).reply).toEqual({
			seq: 1,
			seatId: "ana",
			excerpt: "novo",
			textSeq: 7,
		});
	});
});

describe("currentExcerpt (Phase 2.1 D-11)", () => {
	const wire = (event: StoredEvent): TableEvent =>
		wireEvent(event, quotedMessages([]), viewers.reader);
	const page = (...events: StoredEvent[]): FeedPage => ({
		events: events.map(wire),
		hasMoreBefore: true,
		hasMoreAfter: false,
		beforeCursor: null,
		afterCursor: null,
	});
	const reply: Quote = { seq: 1, seatId: "ana", excerpt: "veio junto", textSeq: 4 };
	const nothing = { story: null, conversation: null, pending: [] };

	it("reads the message where it is loaded, with its newest edit", () => {
		const window = page(stored(1), storedEdit(4, 1, "quatro"), storedEdit(8, 1, "oito"));
		expect(currentExcerpt({ ...nothing, story: window }, reply)).toBe("oito");
		expect(currentExcerpt({ ...nothing, conversation: window }, reply)).toBe("oito");
	});

	it("reads an edit that waits for its message when it is newer than what came", () => {
		const pending = [storedEdit(8, 1, "oito"), storedEdit(6, 1, "seis"), storedEdit(9, 2, "outra")];
		const feed = { ...nothing, story: page(stored(20)), pending: pending.map(wire) };
		expect(currentExcerpt(feed, reply)).toBe("oito");
	});

	it("keeps the text that came when nothing is newer", () => {
		expect(currentExcerpt(nothing, reply)).toBe("veio junto");
		const older = { ...nothing, pending: [wire(storedEdit(3, 1, "três"))] };
		expect(currentExcerpt(older, reply)).toBe("veio junto");
	});

	it("does not go back to a loaded text older than the one that came", () => {
		expect(currentExcerpt({ ...nothing, story: page(stored(1)) }, reply)).toBe("veio junto");
	});
});
