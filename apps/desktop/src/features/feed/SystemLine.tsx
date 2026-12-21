import { BookCheck, BookOpen, LogIn, RotateCcw, Sparkles, type LucideIcon } from "lucide-react";

export type SystemLineKind =
	"created" | "joined" | "chapterStart" | "chapterClosed" | "chapterReopened";

const ICON: Record<SystemLineKind, LucideIcon> = {
	created: Sparkles,
	joined: LogIn,
	chapterStart: BookOpen,
	chapterClosed: BookCheck,
	chapterReopened: RotateCcw,
};

/**
 * D-16: centered system row of the feed ("{nome} criou a mesa.", "{nome} entrou na mesa.") and,
 * from Phase 2, the session lines ("Sessão 3 começou · …", "Sessão 3 encerrada · …").
 */
export function SystemLine({ kind, text }: { kind: SystemLineKind; text: string }) {
	const Icon = ICON[kind];
	return (
		<p className="flex items-center justify-center gap-1 text-center text-sm text-muted-foreground">
			<Icon className="size-4 shrink-0" aria-hidden="true" />
			<span>{text}</span>
		</p>
	);
}
