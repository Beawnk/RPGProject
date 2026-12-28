import type { TextBlockType } from "@rpg/core";
import { describe, expect, it } from "vitest";
import type { DraftBlock } from "@/store/composerSlice";
import { addBlock, blocksToSend, FIRST_BLOCK_ID, openedBlocks } from "./draftBlocks";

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
