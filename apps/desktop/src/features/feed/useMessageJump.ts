import type { Channel } from "@rpg/core";
import { cn } from "cn";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	type RefObject,
} from "react";
import type { ListJump } from "@/features/reply/jumpContext";
import { useAppSelector } from "@/store/hooks";
import { listOpening } from "@/store/tableSlice";
import { ROW_ATTRIBUTE } from "./useFeedPaging";

/** UI-SPEC "Ver": how long the message reached stays highlighted. */
export const HIGHLIGHT_MS = 2000;

/**
 * The way back from a jump (Phase 2.1 UI-SPEC "Voltar para a resposta"), held by whoever holds the
 * list: `answer` is the message the reader left to see what it quotes.
 */
export interface WayBack {
	answer: number | null;
	/** Another answer was left, or (null) there is nothing to go back to any more. */
	leave: (answer: number | null) => void;
}

/**
 * A value that is good only for the list as it is now: another session, or the list opened again
 * (listOpening), throws it away.
 */
export function useWhileOpen<T>(channel: Channel): [T | null, (value: T | null) => void] {
	const key = useAppSelector(
		({ table }) =>
			`${table.tableId}/${channel === "story" ? table.feed.viewedChapter : ""}/${listOpening(table, channel)}`,
	);
	const [held, setHeld] = useState<{ value: T; key: string } | null>(null);
	const hold = useCallback(
		(value: T | null) => setHeld(value === null ? null : { value, key }),
		[key],
	);
	return [held?.key === key ? held.value : null, hold];
}

/** What the row of a message gets while a jump goes to it: the focus, and the highlight (`lit`). */
export function reachedRow(lit: boolean) {
	return {
		tabIndex: -1,
		className: cn(
			"rounded-lg [&>article]:motion-safe:transition-colors [&>article]:motion-safe:duration-150",
			lit && "[&>article]:bg-accent",
		),
	};
}

const rowOf = (scroller: HTMLElement | null, seq: number) =>
	scroller?.querySelector<HTMLElement>(`[${ROW_ATTRIBUTE}="event-${seq}"]`) ?? null;

/**
 * Takes the reader to one message of an open list, shared by the story and the Conversa: straight to
 * the top of it, with the focus and the highlight of 2 s. Three things ask for it: "Ver" and the
 * other tab of the GM, with `jumpTo`, read when the list mounts (`onReached` tells it was done); a
 * quote (`list`, for JumpContext); and "Voltar para a resposta" (`goBack`).
 *
 * Call it after useFeedPaging: that one puts the reading position back in the same commit, and would
 * undo a jump made before it. `landAt` comes from useFeedScroll and `readAnchorAgain` from
 * useFeedPaging. The list calls `noticeAnswer` when it scrolls, and gives `target` and `lit` to its
 * rows.
 */
export function useMessageJump({
	scrollerRef,
	jumpTo = null,
	onReached,
	wayBack: { answer, leave },
	landAt,
	readAnchorAgain,
}: {
	scrollerRef: RefObject<HTMLElement | null>;
	jumpTo?: number | null;
	onReached?: () => void;
	wayBack: WayBack;
	landAt: (top: number) => void;
	readAnchorAgain: () => void;
}) {
	/** Each jump is another object, also to the message of the last one: it lights up again. */
	const [target, setTarget] = useState(() => (jumpTo === null ? null : { seq: jumpTo }));
	const [faded, setFaded] = useState<typeof target>(null);
	const landedRef = useRef<typeof target>(null);

	const jump = useCallback(
		(seq: number, from: number) => {
			if (!rowOf(scrollerRef.current, seq)) return;
			leave(from);
			setTarget({ seq });
		},
		[scrollerRef, leave],
	);
	const list = useMemo<ListJump>(() => ({ jump }), [jump]);

	// Before the paint, once the row reached can take the focus.
	useLayoutEffect(() => {
		const scroller = scrollerRef.current;
		if (!scroller) return;
		if (target !== null && landedRef.current !== target) {
			landedRef.current = target;
			const row = rowOf(scroller, target.seq);
			if (row) {
				const distance = row.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
				landAt(scroller.scrollTop + distance);
				readAnchorAgain();
				row.focus({ preventScroll: true });
			}
			onReached?.();
		}
		noticeAnswer();
	});

	useEffect(() => {
		if (target === null) return;
		const timer = setTimeout(() => setFaded(target), HIGHLIGHT_MS);
		return () => clearTimeout(timer);
	}, [target]);

	/** The answer is in sight again, by whatever moved the list: there is no way back to offer. */
	function noticeAnswer() {
		const scroller = scrollerRef.current;
		const row = answer === null ? null : rowOf(scroller, answer);
		if (!scroller || !row) return;
		const view = scroller.getBoundingClientRect();
		const box = row.getBoundingClientRect();
		if (box.bottom > view.top && box.top < view.bottom) leave(null);
	}

	function goBack() {
		if (answer === null) return;
		leave(null);
		setTarget({ seq: answer });
	}

	return {
		list,
		target: target?.seq ?? null,
		lit: target !== null && faded !== target,
		goBack,
		noticeAnswer,
	};
}
