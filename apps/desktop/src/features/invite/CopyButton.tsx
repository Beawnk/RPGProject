import { Check, Copy } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/clipboard";
import { strings } from "@/strings";

/** UI-SPEC D1: how long the button shows "Copiado!" after a successful copy. */
export const COPIED_MS = 2000;

interface CopyButtonProps {
	text: string;
	label: ReactNode;
	variant?: "outline" | "secondary";
	className?: string;
	/** Called when the clipboard refuses: the caller selects the related text. */
	onFallback: () => void;
	/** Called after a successful copy (lets the caller clear an earlier fallback hint). */
	onCopied?: () => void;
}

/**
 * Copy with feedback, no toast: Check + "Copiado!" for 2 s, announced through a polite live
 * region. Each new copy restarts the 2 s window.
 */
export function CopyButton({
	text,
	label,
	variant = "outline",
	className,
	onFallback,
	onCopied,
}: CopyButtonProps) {
	// A counter, not a boolean: a second copy inside the window restarts the timer.
	const [copiedRun, setCopiedRun] = useState(0);
	const [copied, setCopied] = useState(false);

	useEffect(() => {
		if (copiedRun === 0) return;
		const timer = setTimeout(() => setCopied(false), COPIED_MS);
		return () => clearTimeout(timer);
	}, [copiedRun]);

	async function handleClick() {
		if (await copyText(text)) {
			setCopied(true);
			setCopiedRun((run) => run + 1);
			onCopied?.();
		} else {
			setCopied(false);
			onFallback();
		}
	}

	return (
		<>
			<Button variant={variant} className={className} onClick={() => void handleClick()}>
				{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
				{copied ? strings.invite.copied : label}
			</Button>
			<span aria-live="polite" className="sr-only">
				{copied ? strings.invite.copied : ""}
			</span>
		</>
	);
}
