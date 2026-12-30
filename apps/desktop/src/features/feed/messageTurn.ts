import {
	createContext,
	useContext,
	useLayoutEffect,
	useRef,
	useState,
	useSyncExternalStore,
	type FocusEvent,
	type KeyboardEvent,
	type RefObject,
} from "react";
import { useIsPreview } from "./messagePreview";

/**
 * The message of the turn (Phase 2.1 UI-SPEC "Teclado"). With a button to answer on every message,
 * Tab would stop fifty times before reaching the composer, so in each list only the buttons of one
 * row are in the Tab order. It starts at the last one; ↑, ↓, Home and End pass it on. The turn is
 * kept outside React's state: passing it draws again only the buttons of the two rows involved.
 */

/** What a button of a message does. The arrows stay on the same one where the next row has it. */
export type TurnKind = "quote" | "retry" | "edited" | "reply" | "copy" | "edit" | "view";

/** On the element of a row, with the key that holds the turn. */
export const TURN_ROW_ATTRIBUTE = "data-turn-row";
/** On each button that takes part, with its kind. */
const CONTROL_ATTRIBUTE = "data-turn";

export interface Turn {
	subscribe(listener: () => void): () => void;
	get(): string | null;
	set(key: string | null): void;
}

export function createTurn(): Turn {
	let current: string | null = null;
	const listeners = new Set<() => void>();
	return {
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		get: () => current,
		set(key) {
			if (key === current) return;
			current = key;
			listeners.forEach((listener) => listener());
		},
	};
}

/** The turn of a list, and the row a button is in. */
export const TurnContext = createContext<Turn | null>(null);
export const TurnRowContext = createContext("");

/**
 * Which row holds the turn after a list is drawn, given the keys of its rows with a button, oldest
 * first. `lastSeen` was the last of them before: another one there is a new message, which takes
 * the turn unless the focus is in the list.
 */
export function keptTurn(
	keys: readonly string[],
	current: string | null,
	lastSeen: string | null,
	focusInside: boolean,
): string | null {
	const last = keys.at(-1) ?? null;
	if (current === null || !keys.includes(current)) return last;
	return last !== lastSeen && !focusInside ? last : current;
}

/** Where an arrow, Home or End takes the turn from a button, or null when there is nowhere to go. */
export function turnTarget(
	rows: readonly { key: string; kinds: readonly TurnKind[] }[],
	from: string,
	kind: TurnKind,
	pressed: string,
): { key: string; kind: TurnKind } | null {
	const index = rows.findIndex((row) => row.key === from);
	if (index < 0) return null;
	const to =
		pressed === "ArrowUp"
			? index - 1
			: pressed === "ArrowDown"
				? index + 1
				: pressed === "Home"
					? 0
					: pressed === "End"
						? rows.length - 1
						: index;
	const row = rows[to];
	if (to === index || !row) return null;
	return { key: row.key, kind: row.kinds.includes(kind) ? kind : row.kinds[0]! };
}

const noSubscribe = () => () => {};

/** What a button of a message takes: outside a list, nothing, and Tab reaches it as usual. */
export function useMessageTurn(kind: TurnKind) {
	const turn = useContext(TurnContext);
	const row = useContext(TurnRowContext);
	const preview = useIsPreview();
	const mine = useSyncExternalStore(
		turn?.subscribe ?? noSubscribe,
		() => turn !== null && turn.get() === row,
	);
	if (turn === null || preview) return {};
	return { [CONTROL_ATTRIBUTE]: kind, tabIndex: mine ? 0 : -1 } as const;
}

const controlsOf = (row: Element) => [
	...row.querySelectorAll<HTMLElement>(`[${CONTROL_ATTRIBUTE}]`),
];
const kindOf = (control: HTMLElement) => control.getAttribute(CONTROL_ATTRIBUTE) as TurnKind;

/** The rows of a list that hold a button, in the order they are on screen. */
function rowsOf(list: HTMLElement) {
	return [...list.querySelectorAll<HTMLElement>(`[${TURN_ROW_ATTRIBUTE}]`)]
		.map((element) => ({
			element,
			key: element.getAttribute(TURN_ROW_ATTRIBUTE)!,
			kinds: controlsOf(element).map(kindOf),
		}))
		.filter((row) => row.kinds.length > 0);
}

/**
 * The turn of one list: give `turn` to its rows (TurnContext) and the two handlers to its scroller.
 * The keys are handled once, here. A focus that arrives by itself (a press on a message, a jump
 * from a quote) takes the turn with it.
 */
export function useTurnList(scrollerRef: RefObject<HTMLElement | null>) {
	const [turn] = useState(createTurn);
	const lastSeen = useRef<string | null>(null);

	useLayoutEffect(() => {
		const list = scrollerRef.current;
		if (!list) return;
		const keys = rowsOf(list).map((row) => row.key);
		const inside = list.contains(document.activeElement);
		turn.set(keptTurn(keys, turn.get(), lastSeen.current, inside));
		lastSeen.current = keys.at(-1) ?? null;
	});

	return {
		turn,
		onFocus: ({ target, currentTarget }: FocusEvent) => {
			// React also brings here what is focused in a menu or a dialog opened from a row.
			if (!currentTarget.contains(target)) return;
			const row = target.closest(`[${TURN_ROW_ATTRIBUTE}]`);
			if (row && controlsOf(row).length > 0) turn.set(row.getAttribute(TURN_ROW_ATTRIBUTE));
		},
		onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
			const control = event.target as HTMLElement;
			// Only from a button of a message: in an edit box the arrows belong to the text.
			if (!control.matches(`[${CONTROL_ATTRIBUTE}]`)) return;
			if (!event.currentTarget.contains(control)) return;
			if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
			const from = control.closest(`[${TURN_ROW_ATTRIBUTE}]`)?.getAttribute(TURN_ROW_ATTRIBUTE);
			const rows = rowsOf(event.currentTarget);
			const to = turnTarget(rows, from ?? "", kindOf(control), event.key);
			if (!to) return;
			event.preventDefault();
			const row = rows.find((each) => each.key === to.key)!.element;
			const controls = controlsOf(row);
			// The kind asked for first; a button the screen hides ("Copiar" with a mouse) takes no
			// focus, and the next one is tried.
			controls.sort((a, b) => Number(kindOf(b) === to.kind) - Number(kindOf(a) === to.kind));
			for (const next of controls) {
				next.focus({ preventScroll: true });
				if (document.activeElement !== next) continue;
				row.scrollIntoView?.({ block: "nearest" });
				// A message taller than the list: its button too.
				next.scrollIntoView?.({ block: "nearest" });
				break;
			}
		},
	};
}
