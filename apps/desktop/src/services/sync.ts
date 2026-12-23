import { CATCH_UP_RETRY_MS, catchUpStep } from "@rpg/core";
import { ApiError, catchUp, getSnapshot } from "@/services/api";
import { connectionOpened } from "@/store/connectionSlice";
import type { AppDispatch, RootState } from "@/store/store";
import {
	catchUpApplied,
	feedReloadStarted,
	showChapter,
	snapshotLoaded,
	unrequestedStory,
} from "@/store/tableSlice";

/** The sync of one socket opening. */
export type Sync = {
	/** True once everything missed is on screen; from then on live frames move the cursor. */
	live(): boolean;
	/** Final: clears the retry timer, and nothing of this sync reaches the store any more. */
	stop(): void;
};

const FINAL_REFUSALS: ReadonlySet<ApiError["code"]> = new Set(["not_member", "table_not_found"]);

/** Codes that asking again never changes: they end the table's connection (T-02-05-04). */
export function isFinalRefusal(code: ApiError["code"]): boolean {
	return FINAL_REFUSALS.has(code);
}

/**
 * FEED-08, Phase 2 D-27: brings the table on screen up to date after its socket opened. With a
 * sync cursor it reads the pages of what was missed; without one (first opening, or a reload of
 * D-33) it reads the snapshot, which covers everything, unless openTable's got there first. A session on screen with no messages
 * loaded is read last (showChapter, whose failure the feed shows). A failed read waits CATCH_UP_RETRY_MS and goes on from the current cursor, for as
 * long as the socket stays open (socket.ts stops the sync when it closes). A connection that had
 * dropped counts as open only when all of it is on screen. A final refusal (isFinalRefusal) stops
 * the sync and goes to `onRefused` instead of being asked again.
 */
export function startSync({
	tableId,
	dispatch,
	getState,
	onRefused,
}: {
	tableId: string;
	dispatch: AppDispatch;
	getState: () => RootState;
	onRefused: (code: ApiError["code"]) => void;
}): Sync {
	let stopped = false;
	let live = false;
	let retryTimer: ReturnType<typeof setTimeout> | undefined;

	/** The answer, or null after the wait that follows a failure. Callers check `stopped` next. */
	const read = async <T>(request: Promise<T>): Promise<T | null> => {
		try {
			return await request;
		} catch (error) {
			if (stopped) return null;
			if (error instanceof ApiError && isFinalRefusal(error.code)) {
				stopped = true;
				onRefused(error.code);
				return null;
			}
			await new Promise<void>((resolve) => {
				retryTimer = setTimeout(resolve, CATCH_UP_RETRY_MS);
			});
			return null;
		}
	};

	const run = async (): Promise<void> => {
		let isFirst = true;
		let finished = false;
		while (!finished) {
			const after = getState().table.feed.syncedThrough;
			if (after === null) {
				const snapshot = await read(getSnapshot(tableId));
				if (stopped) return;
				if (snapshot === null) continue;
				// openTable's snapshot got here first: what came after it is a catch-up (WR-01).
				if (getState().table.feed.syncedThrough !== null) continue;
				dispatch(snapshotLoaded(snapshot));
				finished = true;
			} else {
				const page = await read(catchUp(tableId, after));
				if (stopped) return;
				if (page === null) continue;
				const sameSeat = page.mySeatId === getState().table.mySeatId;
				const step = sameSeat ? catchUpStep(after, page, isFirst) : "reload";
				isFirst = false;
				if (step === "reload") {
					dispatch(feedReloadStarted({ tableId }));
					continue;
				}
				dispatch(catchUpApplied({ tableId, page }));
				finished = step === "done";
			}
		}
		live = true;
		// A list newer than the read, or one of the pages, moved the screen to a session with nothing
		// loaded; or its request failed while the connection was down.
		const number = unrequestedStory(getState().table);
		if (number !== null) {
			await dispatch(showChapter({ tableId, number }));
			if (stopped) return;
		}
		if (getState().connection.lostAt !== null) dispatch(connectionOpened(Date.now()));
	};
	void run();

	return {
		live: () => live && !stopped,
		stop: () => {
			stopped = true;
			clearTimeout(retryTimer);
		},
	};
}
