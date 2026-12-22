import { useCallback, useSyncExternalStore } from "react";

/**
 * Whether a CSS media query matches, followed live. For what a CSS class cannot do: not mounting
 * something that would be hidden. `fallback` answers where matchMedia does not exist (jsdom).
 */
export function useMediaQuery(query: string, fallback: boolean): boolean {
	const subscribe = useCallback(
		(onChange: () => void) => {
			const list = window.matchMedia?.(query);
			list?.addEventListener("change", onChange);
			return () => list?.removeEventListener("change", onChange);
		},
		[query],
	);
	return useSyncExternalStore(subscribe, () => window.matchMedia?.(query).matches ?? fallback);
}
