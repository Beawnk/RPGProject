import type { Channel } from "@rpg/core";
import { cn } from "cn";
import {
	useCallback,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useRef,
	useState,
	useSyncExternalStore,
	type RefObject,
} from "react";
import type { JumpSearch, ListJumpControls } from "@/features/reply/jumpContext";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { listOpening, loadPage } from "@/store/tableSlice";
import { nextJumpStep } from "./jump";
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
	/** The answer was left in the other tab of the GM. */
	elsewhere?: boolean;
	/**
	 * Only for the GM, who reads the story in two lists: the other one opens on `seq`. `from` is the
	 * answer left here, or null for the way back.
	 */
	otherTab?: (seq: number, from: number | null) => void;
}

/** Changes when the list shows another session or was opened again (listOpening). */
function useListKey(channel: Channel): string {
	return useAppSelector(
		({ table }) =>
			`${table.tableId}/${channel === "story" ? table.feed.viewedChapter : ""}/${listOpening(table, channel)}`,
	);
}

/** A value that is good only for the list as it is now (useListKey): any other throws it away. */
export function useWhileOpen<T>(channel: Channel): [T | null, (value: T | null) => void] {
	const key = useListKey(channel);
	const [held, setHeld] = useState<{ value: T; key: string } | null>(null);
	const hold = useCallback(
		(value: T | null) => setHeld(value === null ? null : { value, key }),
		[key],
	);
	const past = held !== null && held.key !== key;
	// Really thrown away, or it would be good again for whoever comes back to that session.
	if (past) setHeld(null);
	return [held === null || past ? null : held.value, hold];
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
 * the top of it, with the focus and the highlight of 2 s. Three things ask for it: "Ver", with
 * `jumpTo`, read when the list mounts (`onReached` tells it was done); a quote, through `list` (the
 * value of JumpContext), whose original is looked for in the pages before when it is not loaded; and
 * "Voltar para a resposta" (`goBack`). In the GM's two lists a loaded message may have no row of its
 * own in this one: the other tab opens on it.
 *
 * Call it after useFeedPaging: that one puts the reading position back in the same commit in which a
 * page enters, and would undo a jump made before it. `landAt` comes from useFeedScroll and
 * `readAnchorAgain` from useFeedPaging. The list calls `list.stop` when the reader scrolls it, and
 * `noticeAnswer` at any scroll, and gives `target` and `lit` to its rows. `onSearch`: a quote was
 * clicked.
 */
export function useMessageJump({
	scrollerRef,
	channel,
	list,
	jumpTo = null,
	onReached,
	onSearch,
	wayBack: { answer, leave, elsewhere = false, otherTab },
	landAt,
	readAnchorAgain,
}: {
	scrollerRef: RefObject<HTMLElement | null>;
	channel: Channel;
	list: ListJumpControls;
	jumpTo?: number | null;
	onReached?: () => void;
	onSearch?: () => void;
	wayBack: WayBack;
	landAt: (top: number) => void;
	readAnchorAgain: () => void;
}) {
	const dispatch = useAppDispatch();
	const { tableId, feed, paging } = useAppSelector((state) => state.table);
	const window = channel === "story" ? feed.story : feed.conversation;
	const { older } = paging[channel];
	const key = useListKey(channel);
	/** Each jump is another object, also to the message of the last one: it lights up again. */
	const [target, setTarget] = useState(() => (jumpTo === null ? null : { seq: jumpTo }));
	const [faded, setFaded] = useState<typeof target>(null);
	/** The search that already gave a step. */
	const steppedRef = useRef<JumpSearch | null>(null);

	/** Puts a message at the top of the list. False when it has no row of its own here. */
	function reach(seq: number): boolean {
		const scroller = scrollerRef.current;
		const row = rowOf(scroller, seq);
		if (!scroller || !row) return false;
		const distance = row.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
		landAt(scroller.scrollTop + distance);
		readAnchorAgain();
		return true;
	}

	const reachFirst = useEffectEvent(() => {
		if (jumpTo === null) return;
		reach(jumpTo);
		onReached?.();
	});
	useLayoutEffect(() => reachFirst(), []);

	// The list changes under the search: it ends, and nothing is said about it.
	useLayoutEffect(() => () => list.stop(), [list, key]);

	/** One step of the search. */
	function advance() {
		const search = list.current();
		if (search?.status !== "searching") return;
		const first = steppedRef.current !== search;
		steppedRef.current = search;
		if (first) onSearch?.();
		const step = nextJumpStep({
			inWindow: window?.events.some((event) => event.seq === search.seq) ?? false,
			// A page that failed before the click is no failure of this search: it is asked for again.
			older: first && older === "failed" ? "idle" : older,
			hasMoreBefore: window?.hasMoreBefore ?? false,
		});
		if (step === "load" && tableId !== null) {
			const chapterNumber = channel === "story" ? feed.viewedChapter : null;
			void dispatch(loadPage({ tableId, channel, chapterNumber, direction: "older" }));
		} else if (step === "reach" && reach(search.seq)) {
			list.stop();
			leave(search.from);
			setTarget({ seq: search.seq });
		} else if (step === "reach" && otherTab) {
			list.stop();
			otherTab(search.seq, search.from);
		} else if (step !== "wait") {
			list.fail();
		}
	}
	// On each commit: the click, a page that enters, a page that fails.
	useSyncExternalStore(list.subscribe, list.current);
	useLayoutEffect(advance);

	// The row can take the focus only once it was drawn as the target.
	useLayoutEffect(() => {
		if (target !== null) rowOf(scrollerRef.current, target.seq)?.focus({ preventScroll: true });
	}, [scrollerRef, target]);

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
	useLayoutEffect(noticeAnswer);

	function goBack() {
		if (answer === null) return;
		if (elsewhere) {
			otherTab?.(answer, null);
			return;
		}
		leave(null);
		if (reach(answer)) setTarget({ seq: answer });
	}

	return {
		target: target?.seq ?? null,
		lit: target !== null && faded !== target,
		goBack,
		noticeAnswer,
	};
}
