import type { Audience } from "@rpg/core";
import { describe, expect, it } from "vitest";
import type { DraftReply } from "@/store/composerSlice";
import { makeSeat } from "@/test/fixtures";
import { startReply, type ReplyDraft } from "./replyDraft";

const player = (id: string) => makeSeat({ id, role: "player", displayName: id });
const seats = [
	makeSeat(),
	...["ana", "bia", "caio", "marina"].map(player),
	{ ...player("old"), status: "inactive" as const },
];
/** Ana writes. */
const reader = { seats, mySeatId: "ana" };

const answerTo = (seq: number, seatId: string, audience: Audience): DraftReply => ({
	original: { seq, seatId, audience, chapterNumber: 1 },
	excerpt: "Oi?",
	textSeq: seq,
});
const publicOne = answerTo(1, "marina", { kind: "table" });
const ofMarina = answerTo(2, "marina", { kind: "whisper", to: ["ana"] });
const ofBoth = answerTo(3, "marina", { kind: "whisper", to: ["ana", "bia"] });
const ofNobody = answerTo(4, "old", { kind: "whisper", to: ["ana"] });

const fresh: ReplyDraft = { recipients: [], reply: null };

describe("startReply (Phase 2.1 UI-SPEC 'Ao escolher Responder')", () => {
	it("a public message leaves 'Para:' as it is", () => {
		expect(startReply(fresh, publicOne, reader)).toEqual({
			recipients: [],
			reply: { ...publicOne, before: null },
		});
		const whispering = { ...fresh, recipients: ["caio"] };
		expect(startReply(whispering, publicOne, reader).recipients).toEqual(["caio"]);
	});

	it("a whisper takes 'Para:' to who is in it, and keeps what was there", () => {
		const whispering = { ...fresh, recipients: ["caio"] };
		expect(startReply(whispering, ofBoth, reader)).toEqual({
			recipients: ["marina", "bia"],
			reply: { ...ofBoth, before: ["caio"] },
		});
	});

	it("from one whisper to another, what is kept is from before the first", () => {
		const first = startReply(fresh, ofMarina, reader);
		expect(startReply(first, ofBoth, reader)).toEqual({
			recipients: ["marina", "bia"],
			reply: { ...ofBoth, before: [] },
		});
	});

	it("from a whisper to a public message, 'Para:' stays with the same people and nothing is kept", () => {
		const first = startReply(fresh, ofBoth, reader);
		const second = startReply(first, publicOne, reader);
		expect(second).toEqual({
			recipients: ["marina", "bia"],
			reply: { ...publicOne, before: null },
		});
		// So a third whisper keeps the people of the first, not "Todos".
		expect(startReply(second, ofMarina, reader).reply?.before).toEqual(["marina", "bia"]);
	});

	it("with nobody of the whisper left, nothing changes", () => {
		const whispering = startReply(fresh, ofMarina, reader);
		expect(startReply(whispering, ofNobody, reader)).toBe(whispering);
	});
});
