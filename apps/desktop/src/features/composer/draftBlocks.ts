import { normalizeText, type TextBlock, type TextBlockType } from "@rpg/core";
import type { DraftBlock, RemovedBlock } from "@/store/composerSlice";

/*
 * The rules of the blocks being written (FEED-10, Phase 2.1 UI-SPEC "Compositor da história"), as
 * pure functions: ids come from the caller.
 */

/** The id of the block an untouched composer draws, so its box stays the same once written in. */
export const FIRST_BLOCK_ID = "first";

/** What takes the focus after a change, on screen. */
export interface BlockFocus {
	id: string;
	part: "box";
}

/** A change of the draft: what it holds afterwards and where the focus goes. */
export interface DraftChange {
	blocks: DraftBlock[];
	removed: RemovedBlock | null;
	focus: BlockFocus;
}

/** The blocks on screen: the written ones, or the one empty block of an untouched draft. */
export function openedBlocks(blocks: readonly DraftBlock[], type: TextBlockType): DraftBlock[] {
	return blocks.length > 0 ? [...blocks] : [{ id: FIRST_BLOCK_ID, type, text: "" }];
}

/** Nothing anybody could see, by the rule the server applies to a text. */
export const isEmptyBlock = (block: DraftBlock): boolean => normalizeText(block.text) === "";

/** What the "+" does: a new block at the end, or the last one, when empty, with that type. */
export function addBlock(
	blocks: readonly DraftBlock[],
	added: { id: string; type: TextBlockType },
): DraftChange {
	const last = blocks.at(-1);
	const reused = last && isEmptyBlock(last) ? { ...last, type: added.type } : null;
	const block = reused ?? { ...added, text: "" };
	return {
		blocks: [...(reused ? blocks.slice(0, -1) : blocks), block],
		removed: null,
		focus: { id: block.id, part: "box" },
	};
}

/** What goes to the server: no empty block and no local id. */
export function blocksToSend(blocks: readonly DraftBlock[]): TextBlock[] {
	return blocks.filter((block) => !isEmptyBlock(block)).map(({ type, text }) => ({ type, text }));
}
