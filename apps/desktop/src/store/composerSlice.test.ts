import type { TextBlockType } from "@rpg/core";
import { describe, expect, it } from "vitest";
import {
	composerReducer,
	draftChanged,
	editChanged,
	editClosed,
	editFailed,
	editFocused,
	editSending,
	editStarted,
	nextSessionAsked,
	recipientsChosen,
	replyCancelled,
	replyStarted,
	sendFailed,
	sendStarted,
	sendSucceeded,
	tabChosen,
	type ComposerState,
	type DraftReply,
} from "./composerSlice";
import { makeSeat } from "@/test/fixtures";
import { tableRefused } from "./tableSlice";

const TABLE = "t1";
const conversation = { tableId: TABLE, channel: "conversation" as const };
const story = { tableId: TABLE, channel: "story" as const };

const block = (text: string, type: TextBlockType = "action", id = "first") => ({ id, type, text });
/** The draft holding one block with this text: what typing in the box does. */
const typed = (
	key: { tableId: string; channel: "story" | "conversation" },
	text: string,
): ReturnType<typeof draftChanged> =>
	draftChanged({ ...key, blocks: [block(text)], removed: null });
const textIn = (draft: ComposerState["drafts"][string]["story"]) =>
	draft?.blocks.map((item) => item.text).join();

type Action = Parameters<typeof composerReducer>[1];
const run = (...actions: Action[]): ComposerState =>
	actions.reduce(composerReducer, composerReducer(undefined, { type: "init" }));

describe("composerSlice drafts", () => {
	it("keeps one draft per table and per channel", () => {
		const { drafts } = run(
			typed(conversation, "fora"),
			typed(story, "dentro"),
			typed({ tableId: "t2", channel: "story" }, "outra mesa"),
		);
		expect(textIn(drafts[TABLE]?.conversation)).toBe("fora");
		expect(textIn(drafts[TABLE]?.story)).toBe("dentro");
		expect(textIn(drafts["t2"]?.story)).toBe("outra mesa");
		expect(drafts["t2"]?.conversation).toBeUndefined();
	});

	it("keeps text and pending id after a failure, and clears the failure when the text changes", () => {
		const failed = run(
			typed(conversation, "oi"),
			sendStarted({ ...conversation, cmdId: "a", signature: "s" }),
			sendFailed({ ...conversation, cmdId: "a" }),
		);
		expect(failed.drafts[TABLE]?.conversation).toEqual({
			blocks: [block("oi")],
			removed: null,
			reply: null,
			warned: [],
			boxEpoch: 0,
			pending: { cmdId: "a", signature: "s" },
			sendState: "failed",
		});
		const edited = composerReducer(failed, typed(conversation, "oi!"));
		expect(edited.drafts[TABLE]?.conversation?.sendState).toBe("idle");
	});

	it("remembers the list a refused send was based on until the text or the send changes (D-15)", () => {
		const refused = run(
			typed(story, "oi"),
			sendStarted({ ...story, cmdId: "a", signature: "s" }),
			sendFailed({ ...story, cmdId: "a", refusedRevision: 1 }),
		);
		expect(refused.drafts[TABLE]?.story).toEqual({
			blocks: [block("oi")],
			removed: null,
			reply: null,
			warned: [],
			boxEpoch: 0,
			pending: { cmdId: "a", signature: "s" },
			sendState: "failed",
			refusedRevision: 1,
		});
		for (const action of [
			typed(story, "oi!"),
			sendStarted({ ...story, cmdId: "a", signature: "s" }),
		]) {
			expect(
				composerReducer(refused, action).drafts[TABLE]?.story?.refusedRevision,
			).toBeUndefined();
		}
	});

	it("empties only the draft that was sent", () => {
		const { drafts } = run(
			typed(story, "dentro"),
			typed(conversation, "oi"),
			sendStarted({ ...conversation, cmdId: "a", signature: "s" }),
			sendSucceeded({ ...conversation, cmdId: "a" }),
		);
		expect(drafts[TABLE]?.conversation).toEqual({
			blocks: [],
			removed: null,
			reply: null,
			warned: [],
			boxEpoch: 0,
			pending: null,
			sendState: "idle",
		});
		expect(textIn(drafts[TABLE]?.story)).toBe("dentro");
	});

	it("keeps the first type of a player's message, per table, and no other", () => {
		const sentAs = (tableId: string, cmdId: string, firstType: TextBlockType) => [
			sendStarted({ tableId, channel: "story", cmdId, signature: "s" }),
			sendSucceeded({ tableId, channel: "story", cmdId, firstType }),
		];
		const { firstTypeByTable } = run(
			...sentAs(TABLE, "a", "speech"),
			...sentAs("t2", "b", "action"),
			...sentAs(TABLE, "c", "narration"),
			...sentAs(TABLE, "d", "ooc"),
		);
		expect(firstTypeByTable).toEqual({ [TABLE]: "speech", t2: "action" });
	});

	it("ignores the answer of a send that is no longer the pending one", () => {
		const started = run(
			typed(conversation, "novo"),
			sendStarted({ ...conversation, cmdId: "b", signature: "s2" }),
		);
		expect(composerReducer(started, sendSucceeded({ ...conversation, cmdId: "a" }))).toEqual(
			started,
		);
		expect(composerReducer(started, sendFailed({ ...conversation, cmdId: "a" }))).toEqual(started);
	});
});

/** The answer to the message `seq`, with this excerpt. */
const answerTo = (seq: number, excerpt = "Oi?"): DraftReply => ({
	original: { seq, seatId: "ana", audience: { kind: "table" }, chapterNumber: 1 },
	excerpt,
	textSeq: seq,
});

/** Lucas answers it, at a table with Bea, Ana and Bia. */
const reader = {
	seats: ["gm", "lucas", "ana", "bia"].map((id) =>
		makeSeat({ id, role: id === "gm" ? "gm" : "player" }),
	),
	mySeatId: "lucas",
};
const answered = (key: typeof story | typeof conversation, reply: DraftReply) =>
	replyStarted({ ...key, reply, reader });

describe("composerSlice answers (FEED-11)", () => {
	const failedWith = (fields: object) => [
		typed(story, "Bato."),
		answered(story, answerTo(7)),
		sendStarted({ ...story, cmdId: "a", signature: "s" }),
		sendFailed({ ...story, cmdId: "a", ...fields }),
	];

	it("one per composer: the next one takes its place, with the text kept", () => {
		const { drafts } = run(
			typed(story, "Bato."),
			answered(story, answerTo(7)),
			answered(conversation, answerTo(3)),
			answered(story, answerTo(8)),
		);
		expect(drafts[TABLE]?.story?.reply).toMatchObject(answerTo(8));
		expect(textIn(drafts[TABLE]?.story)).toBe("Bato.");
		expect(drafts[TABLE]?.conversation?.reply).toMatchObject(answerTo(3));
	});

	it("choosing and cancelling clear the failure, and typing keeps the answer", () => {
		const failed = run(...failedWith({ refusedRevision: 1 }), typed(story, "Bato!"));
		expect(failed.drafts[TABLE]?.story?.reply).toMatchObject(answerTo(7));
		for (const action of [answered(story, answerTo(8)), replyCancelled({ ...story })]) {
			const draft = run(...failedWith({ refusedRevision: 1 }), action).drafts[TABLE]?.story;
			expect(draft?.sendState).toBe("idle");
			expect(draft).not.toHaveProperty("refusedRevision");
		}
	});

	it("while sending, neither action changes anything", () => {
		const sending = run(
			typed(story, "Bato."),
			answered(story, answerTo(7)),
			sendStarted({ ...story, cmdId: "a", signature: "s" }),
		);
		expect(composerReducer(sending, replyCancelled({ ...story }))).toEqual(sending);
		expect(composerReducer(sending, answered(story, answerTo(8)))).toEqual(sending);
		// The composer of the other channel is not sending.
		const other = answered(conversation, answerTo(3));
		expect(composerReducer(sending, other).drafts[TABLE]?.conversation?.reply).toMatchObject(
			answerTo(3),
		);
	});

	it("a refused answer stays refused whatever is typed, until it is cancelled or changed", () => {
		const refused = run(...failedWith({ replyRefused: true }), typed(story, "Bato de novo."));
		expect(refused.drafts[TABLE]?.story?.replyRefused).toBe(true);
		for (const action of [answered(story, answerTo(8)), replyCancelled({ ...story })]) {
			expect(composerReducer(refused, action).drafts[TABLE]?.story).not.toHaveProperty(
				"replyRefused",
			);
		}
	});

	it("a whisper takes 'Para:' along in one action, and keeps what was chosen before", () => {
		const whisper = answerTo(7);
		whisper.original.audience = { kind: "whisper", to: ["bia", "lucas"] };
		const chosen = recipientsChosen({ ...story, to: ["bia"] });
		const state = run(chosen, answered(story, whisper));
		expect(state.recipients[TABLE]).toEqual({ story: ["ana", "bia"] });
		expect(state.drafts[TABLE]?.story?.reply).toEqual({ ...whisper, before: ["bia"] });

		// A message on its way keeps its destination too.
		const sending = run(chosen, sendStarted({ ...story, cmdId: "a", signature: "s" }));
		expect(composerReducer(sending, answered(story, whisper))).toEqual(sending);
	});

	describe("the notice about new readers", () => {
		const whisper = answerTo(7);
		whisper.original.audience = { kind: "whisper", to: ["bia", "lucas"] };
		const toBia = recipientsChosen({ ...story, to: ["bia"] });
		const warned = [toBia, typed(story, "psiu"), answered(story, whisper)];
		const noticeAfter = (...actions: Action[]) =>
			run(...warned, ...actions).drafts[TABLE]?.story?.warned;

		it("names who entered, while something is written", () => {
			expect(noticeAfter()).toEqual(["ana"]);
			expect(noticeAfter(typed(story, "psiu!"))).toEqual(["ana"]);
			expect(noticeAfter(typed(story, " "))).toEqual([]);
			const removed = { block: block("psiu", "action", "b"), index: 0 };
			const emptied = draftChanged({ ...story, blocks: [block("")], removed });
			expect(noticeAfter(emptied)).toEqual(["ana"]);
		});

		it("goes away when 'Para:' is changed by hand and when the message is sent", () => {
			const started = sendStarted({ ...story, cmdId: "a", signature: "s" });
			expect(noticeAfter(replyCancelled(story))).toEqual(["ana"]);
			expect(noticeAfter(replyCancelled(story), toBia)).toEqual([]);
			expect(noticeAfter(started, sendFailed({ ...story, cmdId: "a" }))).toEqual(["ana"]);
			expect(noticeAfter(started, sendSucceeded({ ...story, cmdId: "a" }))).toEqual([]);
		});
	});

	it("cancelling the answer to a whisper: 'Para:' goes back only with nothing written, a removed block included", () => {
		const whisper = answerTo(7);
		whisper.original.audience = { kind: "whisper", to: ["lucas"] };
		const started = answered(story, whisper);
		const removed = { block: block("Segredo", "action", "b"), index: 0 };
		const paraAfter = (...actions: Action[]) =>
			run(started, ...actions, replyCancelled(story)).recipients[TABLE]?.story;
		expect(paraAfter()).toEqual([]);
		expect(paraAfter(typed(story, "Segredo"))).toEqual(["ana"]);
		expect(paraAfter(draftChanged({ ...story, blocks: [block("")], removed }))).toEqual(["ana"]);
	});

	it("draws the boxes anew when an answer changes 'Para:' with nothing written, and only then", () => {
		const whisper = answerTo(7);
		whisper.original.audience = { kind: "whisper", to: ["lucas"] };
		const epoch = (...actions: Action[]) => run(...actions).drafts[TABLE]?.story?.boxEpoch;
		const start = answered(story, whisper);
		const erased = [typed(story, "Segredo"), typed(story, "")];
		expect(epoch(start)).toBe(1);
		expect(epoch(start, ...erased, replyCancelled(story))).toBe(2);
		expect(epoch(start, typed(story, "Segredo"), replyCancelled(story))).toBe(1);
		expect(epoch(typed(story, "Oi"), start)).toBe(0);
		expect(epoch(answered(story, answerTo(8)), replyCancelled(story))).toBe(0);
	});

	it("goes away with the message that was sent", () => {
		const { drafts } = run(
			typed(story, "Bato."),
			answered(story, answerTo(7)),
			sendStarted({ ...story, cmdId: "a", signature: "s" }),
			sendSucceeded({ ...story, cmdId: "a" }),
		);
		expect(drafts[TABLE]?.story?.reply).toBeNull();
	});
});

describe("composerSlice tabs", () => {
	it("remembers the last tab of each table", () => {
		const { tabByTable } = run(tabChosen({ tableId: TABLE, tab: "participants" }));
		expect(tabByTable).toEqual({ [TABLE]: "participants" });
	});
});

describe("composerSlice askedNext ('Pedir a próxima sessão')", () => {
	it("keeps the session each table asked about, the last one only", () => {
		const { askedNext } = run(
			nextSessionAsked({ tableId: TABLE, number: 1, closedAt: 10 }),
			nextSessionAsked({ tableId: "t2", number: 4, closedAt: 20 }),
			nextSessionAsked({ tableId: TABLE, number: 1, closedAt: 30 }),
		);
		expect(askedNext).toEqual({
			[TABLE]: { number: 1, closedAt: 30 },
			t2: { number: 4, closedAt: 20 },
		});
	});
});

describe("composerSlice recipients (FEED-04, D-07)", () => {
	it("keeps one destination per table and per composer", () => {
		const { recipients } = run(
			recipientsChosen({ ...story, to: ["ana"] }),
			recipientsChosen({ ...conversation, to: ["bia", "caio"] }),
			recipientsChosen({ tableId: "t2", channel: "story", to: ["dora"] }),
		);
		expect(recipients).toEqual({
			[TABLE]: { story: ["ana"], conversation: ["bia", "caio"] },
			t2: { story: ["dora"] },
		});
	});

	it("keeps the destination through a send, and only a choice changes it", () => {
		const sent = run(
			recipientsChosen({ ...story, to: ["ana"] }),
			typed(story, "psiu"),
			sendStarted({ ...story, cmdId: "a", signature: "s" }),
			sendSucceeded({ ...story, cmdId: "a" }),
		);
		expect(sent.recipients[TABLE]?.story).toEqual(["ana"]);
		expect(
			composerReducer(sent, recipientsChosen({ ...story, to: [] })).recipients[TABLE]?.story,
		).toEqual([]);
	});
});

describe("composerSlice editing (FEED-05)", () => {
	const started = editStarted({ tableId: TABLE, seq: 7, texts: ["Abro a prota."] });

	it("starts with the text of the message, and one edit takes the place of another", () => {
		expect(run(started).editing).toEqual({
			tableId: TABLE,
			seq: 7,
			original: ["Abro a prota."],
			texts: ["Abro a prota."],
			pending: null,
			sendState: "idle",
			openedFrom: "pencil",
			awaitsFocus: true,
		});
		const { editing } = run(started, editStarted({ tableId: TABLE, seq: 8, texts: ["Oi"] }));
		expect(editing).toMatchObject({ seq: 8, original: ["Oi"], texts: ["Oi"] });
	});

	it("remembers that it was opened from the menu, and takes the focus only once", () => {
		const fromMenu = editStarted({
			tableId: TABLE,
			seq: 7,
			texts: ["Oi"],
			openedFrom: "menu",
		});
		expect(run(fromMenu).editing).toMatchObject({ openedFrom: "menu", awaitsFocus: true });
		expect(run(fromMenu, editFocused()).editing).toMatchObject({
			openedFrom: "menu",
			awaitsFocus: false,
		});
	});

	it("changes one text of several, and keeps what the others and the original say", () => {
		const { editing } = run(
			editStarted({ tableId: TABLE, seq: 7, texts: ["Encosto.", "Quem é?", "Empurro."] }),
			editChanged({ index: 1, text: "Quem está aí?" }),
		);
		expect(editing).toMatchObject({
			original: ["Encosto.", "Quem é?", "Empurro."],
			texts: ["Encosto.", "Quem está aí?", "Empurro."],
		});
	});

	it("keeps text and id after a failure; changing the text clears the failure only", () => {
		const failed = run(
			started,
			editChanged({ index: 0, text: "Abro a porta." }),
			editSending({ cmdId: "a", signature: "s" }),
			editFailed({ cmdId: "a", code: "chapter_closed" }),
		);
		expect(failed.editing).toMatchObject({
			original: ["Abro a prota."],
			texts: ["Abro a porta."],
			pending: { cmdId: "a", signature: "s" },
			sendState: "failed",
			failedWith: "chapter_closed",
		});
		const { editing } = composerReducer(failed, editChanged({ index: 0, text: "Abro." }));
		expect(editing).toMatchObject({ sendState: "idle", pending: { cmdId: "a" } });
		expect(editing).not.toHaveProperty("failedWith");
	});

	it("an answer counts only for the save it belongs to", () => {
		const sending = run(started, editSending({ cmdId: "b", signature: "s" }));
		expect(composerReducer(sending, editClosed({ cmdId: "a" }))).toEqual(sending);
		expect(composerReducer(sending, editFailed({ cmdId: "a", code: "network" }))).toEqual(sending);
		expect(composerReducer(sending, editClosed({ cmdId: "b" })).editing).toBeNull();
	});

	it("discarding closes whatever is open; with nothing open, nothing happens", () => {
		expect(run(started, editClosed()).editing).toBeNull();
		const idle = run();
		for (const action of [
			editChanged({ index: 0, text: "x" }),
			editSending({ cmdId: "a", signature: "s" }),
			editFailed({ cmdId: "a", code: "network" }),
			editClosed(),
		]) {
			expect(composerReducer(idle, action)).toEqual(idle);
		}
	});
});

describe("composerSlice when the table refuses this device (Phase 2 D-22, T-02-15-02)", () => {
	const SECRET = "Não conta para ninguém.";
	const secretEdit = editStarted({ tableId: TABLE, seq: 5, texts: [SECRET] });
	const written = [
		typed(story, SECRET),
		recipientsChosen({ ...story, to: ["ana"] }),
		typed(conversation, "fora"),
		nextSessionAsked({ tableId: TABLE, number: 1, closedAt: 5 }),
		typed({ tableId: "t2", channel: "story" }, "outra mesa"),
		recipientsChosen({ tableId: "t2", channel: "story", to: ["bia"] }),
		nextSessionAsked({ tableId: "t2", number: 2, closedAt: 9 }),
	];

	it.each(["seat_moved", "not_member"] as const)(
		"%s drops what was written there, in whatever case the id comes, and nothing of another table",
		(code) => {
			const state = run(
				...written,
				secretEdit,
				tableRefused({ tableId: TABLE.toUpperCase(), code }),
			);
			expect(JSON.stringify(state)).not.toContain(SECRET);
			expect(Object.keys(state.drafts)).toEqual(["t2"]);
			expect(textIn(state.drafts["t2"]?.story)).toBe("outra mesa");
			expect(state.recipients).toEqual({ t2: { story: ["bia"] } });
			expect(state.askedNext).toEqual({ t2: { number: 2, closedAt: 9 } });
			expect(state.editing).toBeNull();
		},
	);

	it.each(["seat_moved", "not_member"] as const)(
		"%s also drops a removed block that 'Desfazer' could still bring back (T-02.1-03-02)",
		(code) => {
			const state = run(
				draftChanged({
					...story,
					blocks: [block("fica")],
					removed: { block: block(SECRET, "speech", "b"), index: 1 },
				}),
				tableRefused({ tableId: TABLE, code }),
			);
			expect(state.drafts[TABLE]).toBeUndefined();
			expect(JSON.stringify(state)).not.toContain(SECRET);
		},
	);

	it.each(["seat_moved", "not_member"] as const)(
		"%s also drops the excerpt of the message being answered (T-02.1-06-07)",
		(code) => {
			const state = run(
				answered(conversation, answerTo(7, SECRET)),
				tableRefused({ tableId: TABLE, code }),
			);
			expect(state.drafts[TABLE]).toBeUndefined();
			expect(JSON.stringify(state)).not.toContain(SECRET);
		},
	);

	it("keeps an open edit of another table", () => {
		const state = run(
			editStarted({ tableId: "t2", seq: 5, texts: ["oi"] }),
			tableRefused({ tableId: TABLE, code: "seat_moved" }),
		);
		expect(state.editing).toMatchObject({ tableId: "t2", seq: 5 });
	});

	it("a table that is not found changes nothing", () => {
		const before = run(...written, secretEdit);
		const refused = tableRefused({ tableId: TABLE, code: "table_not_found" });
		expect(composerReducer(before, refused)).toBe(before);
	});
});
