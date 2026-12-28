import { MAX_BLOCKS, normalizeText, type TextBlock, type TextBlockType } from "@rpg/core";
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
	/** The box of the block, or its button that moves it up. */
	part: "box" | "moveUp";
	caretAtEnd?: boolean;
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

/** Whether the "+" may act: below the limit, or with an empty last block to reuse. */
export function canAdd(blocks: readonly DraftBlock[]): boolean {
	const last = blocks.at(-1);
	return blocks.length < MAX_BLOCKS || (last !== undefined && isEmptyBlock(last));
}

/**
 * What the "+" does: a new block at the end, or the last one, when empty, with that type. Either
 * way the undo of a removed block ends.
 */
export function addBlock(
	blocks: readonly DraftBlock[],
	added: { id: string; type: TextBlockType },
): DraftChange {
	const last = blocks.at(-1);
	if (last && isEmptyBlock(last)) {
		return {
			blocks: [...blocks.slice(0, -1), { ...last, type: added.type }],
			removed: null,
			focus: { id: last.id, part: "box" },
		};
	}
	if (!canAdd(blocks)) {
		return { blocks: [...blocks], removed: null, focus: { id: last!.id, part: "box" } };
	}
	return {
		blocks: [...blocks, { ...added, text: "" }],
		removed: null,
		focus: { id: added.id, part: "box" },
	};
}

/** One click on the type: action becomes speech and back, with the same text. */
export function swapType(
	blocks: readonly DraftBlock[],
	id: string,
	removed: RemovedBlock | null,
): DraftChange {
	return {
		blocks: blocks.map((block) =>
			block.id === id ? { ...block, type: block.type === "action" ? "speech" : "action" } : block,
		),
		removed,
		focus: { id, part: "box", caretAtEnd: true },
	};
}

/** The block changes places with the one above. The first one has nowhere to go. */
export function moveUp(
	blocks: readonly DraftBlock[],
	id: string,
	removed: RemovedBlock | null,
): DraftChange {
	const from = blocks.findIndex((block) => block.id === id);
	const moved = [...blocks];
	if (from > 0) moved.splice(from - 1, 2, blocks[from]!, blocks[from - 1]!);
	// The focus stays on the button, unless the block is now the first, which has none.
	return { blocks: moved, removed, focus: { id, part: from > 1 ? "moveUp" : "box" } };
}

/**
 * Takes a block out, with two or more. One with text can be put back until another is added or
 * removed; an empty one is simply gone. The focus goes to the box before it, or to the new first.
 */
export function removeBlock(
	blocks: readonly DraftBlock[],
	id: string,
	removed: RemovedBlock | null,
): DraftChange {
	const index = blocks.findIndex((block) => block.id === id);
	if (blocks.length < 2 || index < 0) {
		return { blocks: [...blocks], removed, focus: { id, part: "box" } };
	}
	const block = blocks[index]!;
	const left = blocks.filter((other) => other.id !== id);
	return {
		blocks: left,
		removed: isEmptyBlock(block) ? null : { block, index },
		focus: { id: left[Math.max(0, index - 1)]!.id, part: "box", caretAtEnd: true },
	};
}

/** "Desfazer": the removed block back in its place, with its text. */
export function restoreBlock(
	blocks: readonly DraftBlock[],
	{ block, index }: RemovedBlock,
): DraftChange {
	const back = [...blocks];
	back.splice(index, 0, block);
	return { blocks: back, removed: null, focus: { id: block.id, part: "box", caretAtEnd: true } };
}

/**
 * Whether anything written would be lost or sent: a removed block that "Desfazer" can still bring
 * back counts too (the answer to a whisper depends on it).
 */
export function hasWrittenText(
	blocks: readonly DraftBlock[],
	removed: RemovedBlock | null,
): boolean {
	return (
		blocks.some((block) => !isEmptyBlock(block)) ||
		(removed !== null && !isEmptyBlock(removed.block))
	);
}

/** What goes to the server: no empty block and no local id. */
export function blocksToSend(blocks: readonly DraftBlock[]): TextBlock[] {
	return blocks.filter((block) => !isEmptyBlock(block)).map(({ type, text }) => ({ type, text }));
}
