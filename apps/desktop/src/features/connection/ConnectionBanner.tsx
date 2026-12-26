import { Check, Loader2, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { strings } from "@/strings";
import { useConnectionView } from "./useConnectionView";

const s = strings.connection;

/**
 * The band below the S5 header (UI-SPEC "Estados de conexão"): dropped and retrying (only once
 * the drop lasts 3 s), not back after 30 s (with "Tentar agora"), and "Conectado de novo." for
 * 3 s after a drop that was shown. A drop that comes back within 3 s shows nothing, and so does a
 * connection that is well. useConnectionView re-renders it at each time mark.
 */
export function ConnectionBanner({ onRetry }: { onRetry: () => void }) {
	const { banner: state } = useConnectionView();
	if (state === "none") return null;

	return (
		// The clip draws the inset, round shape of the panels without moving the text.
		<div
			role="status"
			data-testid="connection-banner"
			className="flex shrink-0 flex-wrap items-center gap-2 border-b border-transparent bg-warning-surface px-4 py-2 text-sm text-warning-foreground [clip-path:inset(var(--panel-gap)_round_var(--radius-control))] motion-safe:animate-in motion-safe:duration-150 motion-safe:fade-in-0"
		>
			{state === "reconnected" ? (
				<>
					<Check className="size-4 shrink-0 text-presence-online" aria-hidden="true" />
					<p>{s.reconnected}</p>
				</>
			) : (
				<>
					<WifiOff className="size-4 shrink-0" aria-hidden="true" />
					{state === "reconnecting" && (
						<Loader2 className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
					)}
					<p>{state === "reconnecting" ? s.reconnecting : s.failed}</p>
					{state === "failed" && (
						<Button type="button" variant="outline" size="sm" onClick={onRetry}>
							{s.retryNow}
						</Button>
					)}
				</>
			)}
		</div>
	);
}
