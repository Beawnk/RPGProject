import type { PageDirection } from "@rpg/core";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { PageStatus } from "@/store/tableSlice";
import { strings } from "@/strings";

const s = strings.feed;
const TEXT: Record<PageDirection, { loading: string; error: string }> = {
	older: { loading: s.loadingOlder, error: s.olderError },
	newer: { loading: s.loadingNewer, error: s.newerError },
};

/**
 * UI-SPEC "Paginação": the edge of a list that has more messages, while they load and when they
 * could not be read. Nothing the rest of the time.
 */
export function PageEdge({
	direction,
	status,
	onRetry,
}: {
	direction: PageDirection;
	status: PageStatus;
	onRetry: () => void;
}) {
	switch (status) {
		case "idle":
			return null;
		case "loading":
			return (
				// relative: keeps the hidden text inside the list's own scroll.
				<div className="relative flex flex-col gap-2" data-testid="page-skeleton">
					<span className="sr-only">{TEXT[direction].loading}</span>
					<Skeleton className="h-14 w-full" />
					<Skeleton className="h-14 w-full" />
				</div>
			);
		case "failed":
			return (
				<div className="flex flex-wrap items-center justify-center gap-x-2 text-sm text-muted-foreground">
					<p>{TEXT[direction].error}</p>
					<Button type="button" variant="link" className="h-auto p-0" onClick={onRetry}>
						{s.retry}
					</Button>
				</div>
			);
	}
}
