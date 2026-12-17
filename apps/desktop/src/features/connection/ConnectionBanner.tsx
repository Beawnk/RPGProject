import { Check, Loader2, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { bannerState, nextBannerChangeAt } from "./banner";

const s = strings.connection;

/**
 * The band below the S5 header (UI-SPEC "Estados de conexão"): dropped and retrying, not back
 * after 30 s (with "Tentar agora"), and "Conectado de novo." for 3 s. Nothing while all is
 * well. A client timer re-renders it only while a state is waiting for its time mark.
 */
export function ConnectionBanner({ onRetry }: { onRetry: () => void }) {
	const connection = useAppSelector((state) => state.connection);
	const [now, setNow] = useState(() => Date.now());
	const nextAt = nextBannerChangeAt(connection, now);

	useEffect(() => {
		if (nextAt === null) return;
		const timer = setTimeout(() => setNow(Date.now()), Math.max(0, nextAt - Date.now()));
		return () => clearTimeout(timer);
	}, [nextAt]);

	const state = bannerState(connection, now);
	if (state === "none") return null;

	return (
		<div
			role="status"
			data-testid="connection-banner"
			className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-warning-surface px-4 py-2 text-sm text-warning-foreground motion-safe:animate-in motion-safe:duration-150 motion-safe:fade-in-0"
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
