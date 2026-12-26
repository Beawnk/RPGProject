import { Separator } from "@/components/ui/separator";

/** UI-SPEC: centered day divider ("Hoje", "Ontem", "12 de dezembro") between two days. */
export function DayDivider({ label }: { label: string }) {
	return (
		<div className="flex items-center gap-4">
			<div className="flex-1">
				<Separator />
			</div>
			<span className="text-sm font-semibold tracking-(--tracking-title) text-muted-foreground">
				{label}
			</span>
			<div className="flex-1">
				<Separator />
			</div>
		</div>
	);
}
