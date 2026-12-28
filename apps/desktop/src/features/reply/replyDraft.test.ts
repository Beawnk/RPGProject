import type { Audience } from "@rpg/core";
import { describe, expect, it } from "vitest";
import type { DraftReply } from "@/store/composerSlice";
import { makeSeat } from "@/test/fixtures";
import { cancelReply, newReaders, startReply, type ReplyDraft } from "./replyDraft";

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
const ofCaio = answerTo(5, "caio", { kind: "whisper", to: ["ana", "bia"] });
const ofNobody = answerTo(4, "old", { kind: "whisper", to: ["ana"] });

const fresh: ReplyDraft = { recipients: [], reply: null, warned: [], written: false };
const written = { ...fresh, written: true };

describe("startReply (Phase 2.1 UI-SPEC 'Ao escolher Responder')", () => {
	it("a public message leaves 'Para:' as it is", () => {
		expect(startReply(fresh, publicOne, reader)).toEqual({
			...fresh,
			reply: { ...publicOne, before: null },
		});
		const whispering = { ...fresh, recipients: ["caio"] };
		expect(startReply(whispering, publicOne, reader).recipients).toEqual(["caio"]);
	});

	it("a whisper takes 'Para:' to who is in it, and keeps what was there", () => {
		const whispering = { ...fresh, recipients: ["caio"] };
		expect(startReply(whispering, ofBoth, reader)).toEqual({
			...fresh,
			recipients: ["marina", "bia"],
			reply: { ...ofBoth, before: ["caio"] },
		});
	});

	it("from one whisper to another, what is kept is from before the first", () => {
		const first = startReply(fresh, ofMarina, reader);
		expect(startReply(first, ofBoth, reader)).toEqual({
			...fresh,
			recipients: ["marina", "bia"],
			reply: { ...ofBoth, before: [] },
		});
	});

	it("from a whisper to a public message, 'Para:' stays with the same people and nothing is kept", () => {
		const first = startReply(fresh, ofBoth, reader);
		const second = startReply(first, publicOne, reader);
		expect(second).toEqual({
			...fresh,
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

describe("cancelReply (Phase 2.1 UI-SPEC 'Cancelar')", () => {
	it("never changes 'Para:' in the answer to a public message", () => {
		for (const recipients of [[], ["caio"]]) {
			const now = startReply({ ...fresh, recipients }, publicOne, reader);
			expect(cancelReply(now)).toEqual({ ...fresh, recipients });
		}
	});

	it("does nothing without an answer", () => {
		expect(cancelReply(written)).toEqual(written);
	});
});

describe("newReaders (Phase 2.1 UI-SPEC 'Aviso de destino', author E)", () => {
	const now = { ...written, recipients: ["marina"] };

	it("is who was not in 'Para:', only when something is written", () => {
		expect(newReaders(now, ["marina", "bia"], seats)).toEqual(["bia"]);
		expect(newReaders({ ...now, written: false }, ["marina", "bia"], seats)).toEqual([]);
	});

	it("is nobody coming from 'Todos', who would all have got it", () => {
		expect(newReaders(written, ["marina", "bia"], seats)).toEqual([]);
	});

	it("never counts the GM, who already reads every whisper", () => {
		expect(newReaders(now, ["marina", "gm"], seats)).toEqual([]);
		expect(newReaders(now, ["gm", "bia"], seats)).toEqual(["bia"]);
	});

	it("keeps the names already said that are still in 'Para:', and adds who enters now", () => {
		const warned = { ...now, recipients: ["marina", "bia"], warned: ["bia"] };
		expect(newReaders(warned, ["bia", "caio"], seats)).toEqual(["bia", "caio"]);
		expect(newReaders(warned, ["marina"], seats)).toEqual([]);
	});
});

/**
 * Whole sequences, each step with who "Para:" has, whether it is locked, and who the notice names
 * (T-02.1-07-03, T-02.1-07-04). "write" and "clear" are what the slice does when the text changes:
 * a block that "Desfazer" can bring back is still written.
 */
describe("'Para:' never widens by itself (FEED-11, Phase 2.1 D-10)", () => {
	type Step = "write" | "clear" | "cancel" | DraftReply;
	type Seen = [to: string[], locked: boolean, warned?: string[]];

	const step = (now: ReplyDraft, action: Step): ReplyDraft => {
		if (action === "write") return { ...now, written: true };
		if (action === "clear") return { ...now, written: false, warned: [] };
		if (action === "cancel") return cancelReply(now);
		return startReply(now, action, reader);
	};

	it.each<[string, string[], [Step, Seen][]]>([
		[
			"from 'Todos', with text: the whisper stays after the answer",
			[],
			[
				["write", [[], false]],
				[ofMarina, [["marina"], true]],
				["cancel", [["marina"], false]],
				[publicOne, [["marina"], false]],
				["cancel", [["marina"], false]],
			],
		],
		[
			"from 'Todos', nothing written: back to 'Todos'",
			[],
			[
				[ofMarina, [["marina"], true]],
				["cancel", [[], false]],
			],
		],
		[
			"written during the answer, removed or not",
			[],
			[
				[ofMarina, [["marina"], true]],
				["write", [["marina"], true]],
				["cancel", [["marina"], false]],
			],
		],
		[
			"everything erased before cancelling",
			["caio"],
			[
				["write", [["caio"], false]],
				[ofBoth, [["marina", "bia"], true, ["marina", "bia"]]],
				["clear", [["marina", "bia"], true]],
				["cancel", [["caio"], false]],
			],
		],
		[
			"one whisper after another, with text: each new person is named",
			["marina"],
			[
				["write", [["marina"], false]],
				[ofMarina, [["marina"], true]],
				[ofBoth, [["marina", "bia"], true, ["bia"]]],
				[ofCaio, [["caio", "bia"], true, ["caio", "bia"]]],
				["cancel", [["caio", "bia"], false, ["caio", "bia"]]],
			],
		],
		[
			"one whisper after another, nothing written: back to before the first",
			["caio"],
			[
				[ofMarina, [["marina"], true]],
				[ofBoth, [["marina", "bia"], true]],
				["cancel", [["caio"], false]],
			],
		],
		[
			"a whisper and then a public message: what was kept is thrown away",
			[],
			[
				[ofBoth, [["marina", "bia"], true]],
				[publicOne, [["marina", "bia"], false]],
				["cancel", [["marina", "bia"], false]],
			],
		],
		[
			"the notice stays through a public message and a cancel",
			["marina"],
			[
				["write", [["marina"], false]],
				[ofBoth, [["marina", "bia"], true, ["bia"]]],
				[publicOne, [["marina", "bia"], false, ["bia"]]],
				["cancel", [["marina", "bia"], false, ["bia"]]],
			],
		],
	])("%s", (_name, recipients, steps) => {
		let now: ReplyDraft = { ...fresh, recipients };
		for (const [action, [to, locked, warned = []]] of steps) {
			now = step(now, action);
			const what = typeof action === "string" ? action : `answer ${action.original.seq}`;
			expect(now.recipients, `${what}: Para`).toEqual(to);
			expect(now.reply?.original.audience.kind === "whisper", `${what}: lock`).toBe(locked);
			expect(now.warned, `${what}: notice`).toEqual(warned);
		}
	});
});
