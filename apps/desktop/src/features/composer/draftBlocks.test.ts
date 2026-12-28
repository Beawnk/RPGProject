import type { TextBlockType } from "@rpg/core";
import { describe, expect, it } from "vitest";
import type { DraftBlock } from "@/store/composerSlice";
import {
	addBlock,
	blocksToSend,
	canAdd,
	FIRST_BLOCK_ID,
	hasWrittenText,
	moveUp,
	openedBlocks,
	removeBlock,
	restoreBlock,
	swapType,
} from "./draftBlocks";

const block = (id: string, text = "", type: TextBlockType = "action"): DraftBlock => ({
	id,
	type,
	text,
});

describe("openedBlocks", () => {
	it("draws one empty block of the opening type while the draft is untouched", () => {
		expect(openedBlocks([], "speech")).toEqual([block(FIRST_BLOCK_ID, "", "speech")]);
	});

	it("keeps what was written", () => {
		const written = [block("a", "oi")];
		expect(openedBlocks(written, "speech")).toEqual(written);
	});
});

describe("addBlock (the '+')", () => {
	it("adds at the end, with the focus in the new box", () => {
		const change = addBlock([block("a", "Corro.")], { id: "b", type: "speech" });
		expect(change).toEqual({
			blocks: [block("a", "Corro."), block("b", "", "speech")],
			removed: null,
			focus: { id: "b", part: "box" },
		});
	});

	it.each(["", "  \n "])("reuses an empty last block (%j), changing only its type", (empty) => {
		const change = addBlock([block("a", "Corro."), block("b", empty)], { id: "c", type: "speech" });
		expect(change.blocks).toEqual([block("a", "Corro."), block("b", empty, "speech")]);
		expect(change.focus).toEqual({ id: "b", part: "box" });
	});
});

describe("blocksToSend", () => {
	it("leaves out the empty blocks and the local ids, in order", () => {
		const draft = [block("a", "Corro."), block("b", "  "), block("c", "Ei!", "speech")];
		expect(blocksToSend(draft)).toEqual([
			{ type: "action", text: "Corro." },
			{ type: "speech", text: "Ei!" },
		]);
	});

	it("is empty when nothing is written", () => {
		expect(blocksToSend([block("a")])).toEqual([]);
	});
});

/** Ten written blocks, "b1" to "b10", actions and speeches in turn. */
const ten = Array.from({ length: 10 }, (_, i) =>
	block(`b${i + 1}`, `texto ${i + 1}`, i % 2 === 0 ? "action" : "speech"),
);
const two = ten.slice(0, 2);
const one = ten.slice(0, 1);
const ids = (blocks: readonly DraftBlock[]) => blocks.map((item) => item.id);

describe("swapType", () => {
	it.each([
		["one", one, "b1"],
		["two", two, "b2"],
		["ten", ten, "b10"],
	])("with %s block(s) changes that type only, and the cursor goes to the end", (_, blocks, id) => {
		const before = blocks.find((item) => item.id === id)!;
		const change = swapType(blocks, id, null);
		const after = change.blocks.find((item) => item.id === id)!;
		expect(after).toEqual({ ...before, type: before.type === "action" ? "speech" : "action" });
		expect(change.blocks.filter((item) => item.id !== id)).toEqual(
			blocks.filter((item) => item.id !== id),
		);
		expect(change.focus).toEqual({ id, part: "box", caretAtEnd: true });
		expect(swapType(change.blocks, id, null).blocks).toEqual(blocks);
	});

	it("keeps what can still be undone", () => {
		const removed = { block: block("x", "antes"), index: 0 };
		expect(swapType(two, "b1", removed).removed).toBe(removed);
	});
});

describe("moveUp", () => {
	it("with two, the second becomes the first and its box takes the focus", () => {
		const change = moveUp(two, "b2", null);
		expect(ids(change.blocks)).toEqual(["b2", "b1"]);
		expect(change.focus).toEqual({ id: "b2", part: "box" });
	});

	it("with ten, the focus stays on the button of the block that went up", () => {
		const change = moveUp(ten, "b10", null);
		expect(ids(change.blocks).slice(-2)).toEqual(["b10", "b9"]);
		expect(change.focus).toEqual({ id: "b10", part: "moveUp" });
	});

	it("changes nothing for the first block, alone or not", () => {
		expect(moveUp(one, "b1", null).blocks).toEqual(one);
		expect(moveUp(ten, "b1", null).blocks).toEqual(ten);
	});

	it("keeps what can still be undone", () => {
		const removed = { block: block("x", "antes"), index: 1 };
		expect(moveUp(two, "b2", removed).removed).toBe(removed);
	});
});

describe("removeBlock and restoreBlock", () => {
	it.each([
		["the first", "b1", "b2"],
		["a middle one", "b5", "b4"],
		["the last", "b10", "b9"],
	])("removes %s of ten and puts it back in its place", (_, id, neighbor) => {
		const change = removeBlock(ten, id, null);
		expect(ids(change.blocks)).toEqual(ids(ten).filter((other) => other !== id));
		expect(change.removed).toEqual({
			block: ten.find((item) => item.id === id),
			index: ids(ten).indexOf(id),
		});
		// The box before it, or the new first one.
		// Its cursor stays where the person left it (Backspace is who asks for the end).
		expect(change.focus).toEqual({ id: neighbor, part: "box" });
		const back = restoreBlock(change.blocks, change.removed!);
		expect(back.blocks).toEqual(ten);
		expect(back.removed).toBeNull();
		expect(back.focus).toEqual({ id, part: "box", caretAtEnd: true });
	});

	it("removes one of two", () => {
		expect(ids(removeBlock(two, "b1", null).blocks)).toEqual(["b2"]);
	});

	it.each(["", " \n "])("an empty block (%j) goes at once, with nothing to undo", (empty) => {
		const older = { block: block("x", "antes"), index: 0 };
		const change = removeBlock([...two, block("e", empty)], "e", older);
		expect(change.blocks).toEqual(two);
		// Removing another block ends the undo of the one before.
		expect(change.removed).toBeNull();
	});

	it("never removes the only block", () => {
		const older = { block: block("x", "antes"), index: 0 };
		expect(removeBlock(one, "b1", older)).toMatchObject({ blocks: one, removed: older });
	});

	it("puts a block back at the end when the list became shorter than its place", () => {
		const back = restoreBlock(one, { block: block("z", "fim"), index: 4 });
		expect(ids(back.blocks)).toEqual(["b1", "z"]);
	});
});

describe("canAdd and the limit of 10", () => {
	it("is true up to nine, and at ten only while the last is empty", () => {
		expect(canAdd(one)).toBe(true);
		expect(canAdd(two)).toBe(true);
		expect(canAdd(ten.slice(0, 9))).toBe(true);
		expect(canAdd(ten)).toBe(false);
		expect(canAdd([...ten.slice(0, 9), block("e")])).toBe(true);
	});

	it("addBlock changes nothing at the limit", () => {
		expect(addBlock(ten, { id: "b11", type: "speech" }).blocks).toEqual(ten);
	});
});

describe("hasWrittenText", () => {
	it("is true for a written block, and for a removed one that can still come back", () => {
		expect(hasWrittenText([block("a")], null)).toBe(false);
		expect(hasWrittenText([block("a", "  ")], null)).toBe(false);
		expect(hasWrittenText(two, null)).toBe(true);
		expect(hasWrittenText([block("a")], { block: block("x", "segredo"), index: 0 })).toBe(true);
	});
});
