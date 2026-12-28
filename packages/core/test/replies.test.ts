import { describe, expect, it } from "vitest";
import {
	canReplyTo,
	currentExcerpt,
	quotedMessages,
	replyAllowed,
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

describe("replyAllowed (FEED-11)", () => {
	const allowed = (original: StoredEvent, chapterNumber: number | null = 1) =>
		replyAllowed({
			original,
			chapterNumber,
			seats: [
				{ id: "ana", status: "active" },
				{ id: "bia", status: "active" },
			],
			authorId: "bia",
			to: [],
		});

	it("takes a public message of the same place", () => {
		expect(allowed(stored(1))).toBe(true);
		expect(allowed(stored(1, { chapterNumber: null }), null)).toBe(true);
		expect(allowed(stored(1), 2)).toBe(false);
		expect(allowed(storedEdit(2, 1, "x"))).toBe(false);
	});

	it("refuses every whisper, even one the author of the answer received", () => {
		expect(allowed(stored(1, { audience: toBia }))).toBe(false);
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
