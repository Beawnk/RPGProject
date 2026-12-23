import { Loader2, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SendError } from "@/features/composer/SendError";
import { reopenChapter } from "@/services/api";
import { useAppDispatch } from "@/store/hooks";
import { chaptersUpdated, showChapterEnd } from "@/store/tableSlice";
import { strings } from "@/strings";

const s = strings.chapters;

/**
 * "Reabrir Sessão {n}" (Phase 2 D-16), with its own error above it. No confirmation: it is the way
 * back from closing. Only for the last closed session while none is open; the server checks too.
 */
export function ReopenButton({
	tableId,
	number,
	className,
}: {
	tableId: string;
	number: number;
	className?: string;
}) {
	const dispatch = useAppDispatch();
	const [pending, setPending] = useState(false);
	const [failed, setFailed] = useState(false);

	async function reopen() {
		if (pending) return;
		setFailed(false);
		setPending(true);
		try {
			const chapters = await reopenChapter(tableId, number);
			dispatch(chaptersUpdated({ tableId, chapters }));
			void dispatch(showChapterEnd({ tableId, number }));
		} catch {
			setFailed(true);
		} finally {
			setPending(false);
		}
	}

	return (
		<div className="flex flex-col items-start gap-2">
			{failed && (
				<SendError error={s.changeError} disabled={pending} onRetry={() => void reopen()} />
			)}
			<Button
				variant="outline"
				className={className}
				disabled={pending}
				onClick={() => void reopen()}
			>
				{pending ? (
					<Loader2 className="animate-spin" aria-hidden="true" />
				) : (
					<RotateCcw aria-hidden="true" />
				)}
				{s.reopen(number)}
			</Button>
		</div>
	);
}
