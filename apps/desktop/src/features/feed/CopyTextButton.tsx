import { cn } from "cn";
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { COPIED_MS } from "@/features/invite/CopyButton";
import { copyText } from "@/lib/clipboard";
import { strings } from "@/strings";
import { MESSAGE_ACTION, MESSAGE_ACTION_CLASS } from "./messageAction";
import { useMessageTurn } from "./messageTurn";

const s = strings.feed;

/**
 * Only on touch, where a message with actions gives up the browser's text selection
 * (MessageArticle): this gives the copy back. With a mouse the text is still selected as usual.
 * The check stays for 2 s, as in the invite; a refusal is written, since an icon would not say it.
 */
export function CopyTextButton({ text }: { text: string }) {
	// A new object for each press, so a second copy restarts the 2 s.
	const [result, setResult] = useState<{ ok: boolean } | null>(null);
	const inTurn = useMessageTurn("copy");
	useEffect(() => {
		if (!result) return;
		const timer = setTimeout(() => setResult(null), COPIED_MS);
		return () => clearTimeout(timer);
	}, [result]);

	const Icon = result?.ok ? Check : Copy;
	return (
		<>
			{result?.ok === false && (
				<span role="alert" className="text-destructive">
					{s.copyTextFailed}
				</span>
			)}
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				aria-label={s.copyText}
				{...MESSAGE_ACTION}
				{...inTurn}
				className={cn(
					MESSAGE_ACTION_CLASS,
					"hidden text-muted-foreground hover:text-foreground pointer-coarse:-my-3 pointer-coarse:inline-flex pointer-coarse:size-11",
				)}
				onClick={() => void copyText(text).then((ok) => setResult({ ok }))}
			>
				<Icon aria-hidden="true" />
			</Button>
			<span aria-live="polite" className="sr-only">
				{result?.ok ? strings.invite.copied : ""}
			</span>
		</>
	);
}
