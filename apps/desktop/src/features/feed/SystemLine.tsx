import { LogIn, Sparkles } from "lucide-react";

export type SystemLineKind = "created" | "joined";

/** D-16: centered system row of the feed ("{nome} criou a mesa." / "{nome} entrou na mesa."). */
export function SystemLine({ kind, text }: { kind: SystemLineKind; text: string }) {
	const Icon = kind === "created" ? Sparkles : LogIn;
	return (
		<p className="flex items-center justify-center gap-1 text-center text-sm text-muted-foreground">
			<Icon className="size-4 shrink-0" aria-hidden="true" />
			<span>{text}</span>
		</p>
	);
}
