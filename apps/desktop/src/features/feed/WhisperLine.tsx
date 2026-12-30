import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextParts } from "@/features/whisper/TextParts";
import { formatNameList, nameListParts } from "@/lib/format";
import { strings } from "@/strings";
import { useMessageTurn } from "./messageTurn";

const s = strings.whisper;

/**
 * UI-SPEC "Aba História": where players whispered among themselves, the GM's story says who and
 * how many, never what, with the look of a system line. "Ver" opens the first of them in the
 * other tab. A long list of names wraps, and "Ver" goes to the next line.
 */
export function WhisperLine({
	names,
	count,
	onView,
}: {
	names: readonly string[];
	count: number;
	onView: () => void;
}) {
	const inTurn = useMessageTurn("view");
	return (
		<div className="flex min-h-8 flex-wrap items-center justify-center gap-x-1 text-center text-sm text-muted-foreground">
			<p className="flex min-w-0 items-center justify-center gap-1">
				<Lock className="size-4 shrink-0" aria-hidden="true" />
				<span className="min-w-0 wrap-anywhere">
					<TextParts parts={nameListParts(names)} />
					{s.whispering}
					{count > 1 && s.whisperingCount(count)}
					<span aria-hidden="true"> ·</span>
				</span>
			</p>
			<Button
				type="button"
				variant="link"
				// Nothing else to press within 12px: the whole 44px for a finger.
				className="h-6 p-0 pointer-coarse:after:h-11"
				aria-label={s.viewLabel(formatNameList(names))}
				{...inTurn}
				onClick={onView}
			>
				{s.view}
			</Button>
		</div>
	);
}
