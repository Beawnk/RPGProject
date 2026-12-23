import {
	BookCheck,
	BookOpen,
	LogIn,
	MonitorSmartphone,
	RotateCcw,
	Sparkles,
	type LucideIcon,
} from "lucide-react";

export type SystemLineKind =
	"created" | "joined" | "recovered" | "chapterStart" | "chapterClosed" | "chapterReopened";

const ICON: Record<SystemLineKind, LucideIcon> = {
	created: Sparkles,
	joined: LogIn,
	recovered: MonitorSmartphone,
	chapterStart: BookOpen,
	chapterClosed: BookCheck,
	chapterReopened: RotateCcw,
};

/**
 * D-16: centered system row of the feed ("{nome} criou a mesa.", "{nome} entrou na mesa.") and,
 * from Phase 2, the session lines ("Sessão 3 começou · …", "Sessão 3 encerrada · …"). A line that
 * starts with a name gets it apart from the rest: `bdi` keeps a right-to-left name from moving
 * the words after it (IN-01).
 */
export function SystemLine({
	kind,
	name,
	text,
}: {
	kind: SystemLineKind;
	name?: string;
	text: string;
}) {
	const Icon = ICON[kind];
	return (
		<p className="flex items-center justify-center gap-1 text-center text-sm text-muted-foreground">
			<Icon className="size-4 shrink-0" aria-hidden="true" />
			<span className="min-w-0 wrap-anywhere">
				{name !== undefined && <bdi>{name}</bdi>}
				{text}
			</span>
		</p>
	);
}
