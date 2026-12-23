import { describe, expect, it } from "vitest";
import {
	applyEdits,
	dropOldEdits,
	EDITABLE_TYPES,
	editMessageSchema,
	editRefusal,
	eventTypeSchema,
	httpStatusFor,
	isSameEdit,
	isSameMessage,
	MAX_MESSAGE_CHARS,
	MAX_VERSIONS,
	versionsSchema,
	type TableEvent,
} from "../src/index";

const message = (seq: number, overrides: Partial<TableEvent> = {}): TableEvent => ({
	seq,
	type: "action",
	seatId: "ana",
	body: `e${seq}`,
	createdAt: 1000 + seq,
	chapterNumber: 1,
	audience: { kind: "table" },
	targetSeq: null,
	...overrides,
});
const edit = (seq: number, targetSeq: number, body: string): TableEvent =>
	message(seq, { type: "message.edited", targetSeq, body });

const clientCmdId = "cmd_0123456789abcdef";

describe("editMessageSchema (FEED-05, D-12)", () => {
	it("takes the text, normalized like a message, and the command id", () => {
		expect(editMessageSchema.parse({ text: "  oi\r\nvocê ", clientCmdId })).toEqual({
			text: "oi\nvocê",
			clientCmdId,
		});
	});

	it("refuses any other field: destination, type and chapter come from the original", () => {
		for (const extra of [
			{ to: [] },
			{ type: "speech" },
			{ channel: "story" },
			{ chapterNumber: 2 },
			{ audience: { kind: "table" } },
		]) {
			expect(editMessageSchema.safeParse({ text: "oi", clientCmdId, ...extra }).success).toBe(
				false,
			);
		}
	});

	it("has the limits of a message: 1 to 8,000 characters, with something to see (IN-01)", () => {
		const accepts = (text: string) => editMessageSchema.safeParse({ text, clientCmdId }).success;
		expect(accepts("a".repeat(MAX_MESSAGE_CHARS))).toBe(true);
		expect(accepts("a".repeat(MAX_MESSAGE_CHARS + 1))).toBe(false);
		expect(accepts("")).toBe(false);
		expect(accepts(" \n ")).toBe(false);
		expect(accepts("\u200B\u2800")).toBe(false);
	});
});

describe("editRefusal (FEED-05, D-09, D-11)", () => {
	const open = { number: 2, closedAt: null };
	const closed = { number: 1, closedAt: 10 };
	const refusal = (original: Partial<TableEvent>, seatId = "ana") =>
		editRefusal({ original: message(5, original), seatId, chapters: [closed, open] });

	it("lets the author edit the four kinds of text while the session is open", () => {
		for (const type of ["narration", "action", "speech"] as const) {
			expect(refusal({ type, chapterNumber: 2 })).toBeNull();
		}
		expect(refusal({ type: "ooc", chapterNumber: null })).toBeNull();
	});

	it("refuses everybody else", () => {
		expect(refusal({ chapterNumber: 2 }, "gm")).toBe("not_author");
		expect(refusal({ type: "ooc", chapterNumber: null }, "gm")).toBe("not_author");
	});

	it("refuses a message of a closed session, or of one that is not there", () => {
		expect(refusal({ chapterNumber: 1 })).toBe("chapter_closed");
		expect(refusal({ chapterNumber: 9 })).toBe("chapter_closed");
	});

	it("refuses every other type, whoever asks: a closed list (FEED-05)", () => {
		for (const type of eventTypeSchema.options) {
			if (EDITABLE_TYPES.includes(type)) continue;
			expect(refusal({ type, chapterNumber: null }), type).toBe("invalid_input");
		}
		expect(EDITABLE_TYPES).toEqual(["narration", "action", "speech", "ooc"]);
	});

	it("each refusal has its HTTP status", () => {
		expect(httpStatusFor("not_author")).toBe(403);
		expect(httpStatusFor("chapter_closed")).toBe(409);
	});
});

describe("isSameEdit (IN-03 for edits)", () => {
	it("is a retry only with the same message and the same text", () => {
		const stored = edit(9, 5, "novo");
		expect(isSameEdit(stored, { targetSeq: 5, text: "novo" })).toBe(true);
		expect(isSameEdit(stored, { targetSeq: 6, text: "novo" })).toBe(false);
		expect(isSameEdit(stored, { targetSeq: 5, text: "outro" })).toBe(false);
	});

	it("a message is never taken for an edit, nor an edit for a message", () => {
		expect(isSameEdit(message(5, { body: "x" }), { targetSeq: 5, text: "x" })).toBe(false);
		const input = { channel: "conversation" as const, text: "x", to: [], clientCmdId };
		expect(isSameMessage(edit(9, 5, "x"), input)).toBe(false);
	});
});

describe("applyEdits (FEED-05)", () => {
	it("gives each message its newest text and when it changed, and leaves the edits out", () => {
		const events = [message(1), message(2), edit(3, 1, "um"), edit(4, 1, "dois")];
		expect(applyEdits(events)).toEqual([
			{ ...message(1), body: "dois", editedAt: 1004, latestEditSeq: 4 },
			{ ...message(2), editedAt: null, latestEditSeq: null },
		]);
	});

	it("the highest seq wins whatever the order", () => {
		const [current] = applyEdits([edit(4, 1, "dois"), message(1), edit(3, 1, "um")]);
		expect(current?.body).toBe("dois");
	});

	it("changes only the text: type, author, audience, time and chapter are the original's", () => {
		const whisper = message(1, { type: "speech", audience: { kind: "whisper", to: ["bia"] } });
		// An edit that says something else about the message is not believed.
		const odd = { ...edit(3, 1, "novo"), seatId: "gm", chapterNumber: 7 };
		expect(applyEdits([whisper, odd])).toEqual([
			{ ...whisper, body: "novo", editedAt: 1003, latestEditSeq: 3 },
		]);
	});

	it("an edit whose message is not there draws nothing", () => {
		expect(applyEdits([edit(3, 1, "solto")])).toEqual([]);
	});

	it("does not change its input", () => {
		const events = [Object.freeze(message(1)), Object.freeze(edit(3, 1, "novo"))];
		applyEdits(Object.freeze(events));
		expect(events[0]?.body).toBe("e1");
	});
});

describe("dropOldEdits", () => {
	it("keeps the messages and the newest edit of each, in order", () => {
		const events = [message(1), message(2), edit(3, 1, "a"), edit(4, 2, "b"), edit(5, 1, "c")];
		expect(dropOldEdits(events).map((event) => event.seq)).toEqual([1, 2, 4, 5]);
	});
});

describe("versionsSchema (FEED-05, D-10)", () => {
	const versions = (count: number) =>
		Array.from({ length: count }, (_, i) => ({ seq: i + 1, text: `v${i}`, createdAt: i }));

	it("takes from one text to MAX_VERSIONS, and never none: the original is always there", () => {
		expect(versionsSchema.safeParse({ versions: versions(1) }).success).toBe(true);
		expect(versionsSchema.safeParse({ versions: versions(MAX_VERSIONS) }).success).toBe(true);
		expect(versionsSchema.safeParse({ versions: versions(MAX_VERSIONS + 1) }).success).toBe(false);
		expect(versionsSchema.safeParse({ versions: [] }).success).toBe(false);
	});
});
