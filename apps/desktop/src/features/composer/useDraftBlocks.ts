import type { Channel, TextBlockType } from "@rpg/core";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { emptyDraft, draftChanged, type RemovedBlock } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { addBlock, openedBlocks, type BlockFocus, type DraftChange } from "./draftBlocks";

/** The mark a control of a block carries, so the focus can be sent to it. */
export const focusMark = ({ id, part }: BlockFocus) => `${part}:${id}`;

/**
 * The blocks one composer is writing (they live in the store, per table and channel) and the focus
 * among them. A request for focus is kept and done in a layout effect, because the box it names may
 * not exist yet.
 */
export function useDraftBlocks({
	tableId,
	channel,
	type,
	formRef,
}: {
	tableId: string;
	channel: Channel;
	/** The type of the one block of an untouched draft. */
	type: TextBlockType;
	/** The form that holds the boxes, from the composer that draws it. */
	formRef: RefObject<HTMLFormElement | null>;
}) {
	const dispatch = useAppDispatch();
	const draft = useAppSelector((state) => state.composer.drafts[tableId]?.[channel]) ?? emptyDraft;
	const blocks = openedBlocks(draft.blocks, type);
	const focusRef = useRef<BlockFocus | null>(null);

	function applyFocus() {
		const request = focusRef.current;
		const form = formRef.current;
		if (!request || !form) return;
		const target = form.querySelector<HTMLElement>(`[data-focus="${focusMark(request)}"]`);
		if (!target) return;
		target.focus();
		// jsdom has no scrollIntoView.
		target.scrollIntoView?.({ block: "nearest" });
		if (document.activeElement === target) focusRef.current = null;
	}
	useLayoutEffect(applyFocus);

	function change(next: { blocks: typeof blocks; removed: RemovedBlock | null }) {
		dispatch(draftChanged({ tableId, channel, ...next }));
	}

	function run({ focus, ...next }: DraftChange) {
		focusRef.current = focus;
		change(next);
	}

	return {
		draft,
		blocks,
		/**
		 * Whether the focus may come back to the boxes after a send: not when the person already moved
		 * to something else (with two composers on screen, a slow answer must not pull it out of the
		 * other).
		 */
		mayRefocus: () => {
			const form = formRef.current;
			const active = document.activeElement;
			const free = active === null || active === document.body;
			return form !== null && (free || form.contains(active));
		},
		/** Asks for the focus once the change on its way is on screen. */
		requestFocus: (focus: BlockFocus) => {
			focusRef.current = focus;
		},
		/** Does a request that could not be done yet: the menu of the "+" held the focus. */
		applyFocus,
		setText: (id: string, text: string) =>
			change({
				blocks: blocks.map((block) => (block.id === id ? { ...block, text } : block)),
				removed: draft.removed,
			}),
		add: (added: TextBlockType) => run(addBlock(blocks, { id: crypto.randomUUID(), type: added })),
	};
}

export type DraftBlocks = ReturnType<typeof useDraftBlocks>;
