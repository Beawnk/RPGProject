import { describe, expect, it } from "vitest";
import {
	composerReducer,
	draftChanged,
	nextSessionAsked,
	recipientsChosen,
	sendFailed,
	sendStarted,
	sendSucceeded,
	tabChosen,
	type ComposerState,
} from "./composerSlice";

const TABLE = "t1";
const conversation = { tableId: TABLE, channel: "conversation" as const };
const story = { tableId: TABLE, channel: "story" as const };

type Action = Parameters<typeof composerReducer>[1];
const run = (...actions: Action[]): ComposerState =>
	actions.reduce(composerReducer, composerReducer(undefined, { type: "init" }));

describe("composerSlice drafts", () => {
	it("keeps one draft per table and per channel", () => {
		const { drafts } = run(
			draftChanged({ ...conversation, text: "fora" }),
			draftChanged({ ...story, text: "dentro" }),
			draftChanged({ tableId: "t2", channel: "story", text: "outra mesa" }),
		);
		expect(drafts[TABLE]?.conversation?.text).toBe("fora");
		expect(drafts[TABLE]?.story?.text).toBe("dentro");
		expect(drafts["t2"]?.story?.text).toBe("outra mesa");
		expect(drafts["t2"]?.conversation).toBeUndefined();
	});

	it("keeps text and pending id after a failure, and clears the failure when the text changes", () => {
		const failed = run(
			draftChanged({ ...conversation, text: "oi" }),
			sendStarted({ ...conversation, cmdId: "a", signature: "s" }),
			sendFailed({ ...conversation, cmdId: "a" }),
		);
		expect(failed.drafts[TABLE]?.conversation).toEqual({
			text: "oi",
			pending: { cmdId: "a", signature: "s" },
			sendState: "failed",
		});
		const edited = composerReducer(failed, draftChanged({ ...conversation, text: "oi!" }));
		expect(edited.drafts[TABLE]?.conversation?.sendState).toBe("idle");
	});

	it("remembers the list a refused send was based on until the text or the send changes (D-15)", () => {
		const refused = run(
			draftChanged({ ...story, text: "oi" }),
			sendStarted({ ...story, cmdId: "a", signature: "s" }),
			sendFailed({ ...story, cmdId: "a", refusedRevision: 1 }),
		);
		expect(refused.drafts[TABLE]?.story).toEqual({
			text: "oi",
			pending: { cmdId: "a", signature: "s" },
			sendState: "failed",
			refusedRevision: 1,
		});
		for (const action of [
			draftChanged({ ...story, text: "oi!" }),
			sendStarted({ ...story, cmdId: "a", signature: "s" }),
		]) {
			expect(
				composerReducer(refused, action).drafts[TABLE]?.story?.refusedRevision,
			).toBeUndefined();
		}
	});

	it("empties only the draft that was sent", () => {
		const { drafts } = run(
			draftChanged({ ...story, text: "dentro" }),
			draftChanged({ ...conversation, text: "oi" }),
			sendStarted({ ...conversation, cmdId: "a", signature: "s" }),
			sendSucceeded({ ...conversation, cmdId: "a" }),
		);
		expect(drafts[TABLE]?.conversation).toEqual({ text: "", pending: null, sendState: "idle" });
		expect(drafts[TABLE]?.story?.text).toBe("dentro");
	});

	it("ignores the answer of a send that is no longer the pending one", () => {
		const started = run(
			draftChanged({ ...conversation, text: "novo" }),
			sendStarted({ ...conversation, cmdId: "b", signature: "s2" }),
		);
		expect(composerReducer(started, sendSucceeded({ ...conversation, cmdId: "a" }))).toEqual(
			started,
		);
		expect(composerReducer(started, sendFailed({ ...conversation, cmdId: "a" }))).toEqual(started);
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
			draftChanged({ ...story, text: "psiu" }),
			sendStarted({ ...story, cmdId: "a", signature: "s" }),
			sendSucceeded({ ...story, cmdId: "a" }),
		);
		expect(sent.recipients[TABLE]?.story).toEqual(["ana"]);
		expect(
			composerReducer(sent, recipientsChosen({ ...story, to: [] })).recipients[TABLE]?.story,
		).toEqual([]);
	});
});
