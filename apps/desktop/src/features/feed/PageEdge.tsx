import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { PageStatus } from "@/store/tableSlice";
import { strings } from "@/strings";

const s = strings.feed;

/**
 * UI-SPEC "Paginação": the edge of a list that has more messages, while they load and when they
 * could not be read. Nothing the rest of the time.
 */
export function PageEdge({ status, onRetry }: { status: PageStatus; onRetry: () => void }) {
	switch (status) {
		case "idle":
			return null;
		case "loading":
			return (
				// relative: keeps the hidden text inside the list's own scroll.
				<div className="relative flex flex-col gap-2" data-testid="page-skeleton">
					<span className="sr-only">{s.loadingOlder}</span>
					<Skeleton className="h-14 w-full" />
					<Skeleton className="h-14 w-full" />
				</div>
			);
		case "failed":
			return (
				<div className="flex flex-wrap items-center justify-center gap-x-2 text-sm text-muted-foreground">
					<p>{s.olderError}</p>
					<Button type="button" variant="link" className="h-auto p-0" onClick={onRetry}>
						{s.retry}
					</Button>
				</div>
			);
	}
}
