import type { Channel, TextBlockType } from "@rpg/core";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { emptyDraft, draftChanged, type RemovedBlock } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { PLAYER_TYPES } from "./blockTypes";
import {
	addBlock,
	canAdd,
	moveUp,
	openedBlocks,
	removeBlock,
	restoreBlock,
	swapType,
	type BlockFocus,
	type DraftChange,
} from "./draftBlocks";

const s = strings.composer;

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
	/** What the focus does not tell a screen reader by itself. */
	const [announcement, setAnnouncement] = useState("");

	function applyFocus() {
		const request = focusRef.current;
		const form = formRef.current;
		if (!request || !form) return;
		const target = form.querySelector<HTMLElement>(`[data-focus="${focusMark(request)}"]`);
		if (!target) return;
		target.focus();
		if (request.caretAtEnd && target instanceof HTMLTextAreaElement) {
			target.setSelectionRange(target.value.length, target.value.length);
		}
		// jsdom has no scrollIntoView.
		target.scrollIntoView?.({ block: "nearest" });
		if (document.activeElement === target) focusRef.current = null;
	}
	const { boxEpoch } = draft;
	const drawnEpoch = useRef(boxEpoch);
	useLayoutEffect(() => {
		if (drawnEpoch.current === boxEpoch) return;
		drawnEpoch.current = boxEpoch;
		// The boxes were drawn anew, and the one that had the focus took it away with it.
		if (document.activeElement !== document.body) return;
		focusRef.current ??= { id: blocks.at(-1)!.id, part: "box" };
	});
	useLayoutEffect(applyFocus);

	function change(next: { blocks: typeof blocks; removed: RemovedBlock | null }) {
		dispatch(draftChanged({ tableId, channel, ...next }));
	}

	function run({ focus, ...next }: DraftChange, said = "") {
		focusRef.current = focus;
		setAnnouncement(said);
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
		removed: draft.removed,
		// A sent message has nothing left to announce.
		announcement: draft.blocks.length === 0 ? "" : announcement,
		/** Whether the "+" may act (the limit of 10). */
		canAdd: canAdd(blocks),
		setText: (id: string, text: string) => {
			setAnnouncement("");
			change({
				blocks: blocks.map((block) => (block.id === id ? { ...block, text } : block)),
				removed: draft.removed,
			});
		},
		add: (added: TextBlockType) => run(addBlock(blocks, { id: crypto.randomUUID(), type: added })),
		swap: (id: string) => run(swapType(blocks, id, draft.removed)),
		moveUp: (id: string) => {
			const place = blocks.findIndex((block) => block.id === id);
			run(moveUp(blocks, id, draft.removed), s.moved(place, blocks.length));
		},
		/** `caretAtEnd`: Backspace goes on writing where the block before ends. */
		remove: (id: string, caretAtEnd: boolean) => {
			const next = removeBlock(blocks, id, draft.removed);
			const type = next.removed?.block.type;
			const said =
				type === "action" || type === "speech" ? s.removed(PLAYER_TYPES[type].label) : "";
			run({ ...next, focus: { ...next.focus, caretAtEnd } }, said);
		},
		undo: () => {
			if (draft.removed) run(restoreBlock(blocks, draft.removed));
		},
	};
}

export type DraftBlocks = ReturnType<typeof useDraftBlocks>;
