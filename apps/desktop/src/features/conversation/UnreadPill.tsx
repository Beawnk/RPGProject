import { cn } from "cn";

/**
 * UI-SPEC "Não lidas": how many messages of the Conversa are new, in the accent, because they are
 * for this person. The control it sits in says it in its accessible name.
 */
export function UnreadPill({ label, className }: { label: string; className?: string }) {
	return (
		<span
			className={cn(
				"inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-sm font-semibold text-primary-foreground",
				className,
			)}
		>
			{label}
		</span>
	);
}
