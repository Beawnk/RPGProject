import { MAX_MESSAGE_CHARS, type MessageCounter as CounterState } from "@rpg/core";
import { cn } from "cn";
import { formatNumber } from "@/lib/format";
import { strings } from "@/strings";

const s = strings.composer;

/** D-12: "6.512 / 8.000", shown from 80% of the limit and announced from 95%. */
export function MessageCounter({
	counter,
	className,
}: {
	counter: CounterState;
	className?: string;
}) {
	if (!counter.visible) return null;
	const count = formatNumber(counter.count);
	const max = formatNumber(MAX_MESSAGE_CHARS);
	return (
		<p
			className={cn(
				"shrink-0 text-right text-sm",
				counter.over ? "text-destructive" : "text-muted-foreground",
				className,
			)}
			aria-live={counter.live ? "polite" : undefined}
		>
			{counter.over
				? s.counterOver(count, max, formatNumber(counter.excess))
				: s.counter(count, max)}
		</p>
	);
}
