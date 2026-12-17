import { useEffect, useState } from "react";
import { useAppSelector } from "@/store/hooks";
import { appearsOnline, bannerState, nextBannerChangeAt } from "./banner";

/**
 * The connection as the screen shows it. The one place that re-renders at the time marks (the
 * end of the 3 s grace, the 30 s mark, the end of "Conectado de novo."), shared by the band and
 * the composer so both flip together. A client timer runs only while a mark is pending.
 */
export function useConnectionView() {
	const connection = useAppSelector((state) => state.connection);
	const [now, setNow] = useState(() => Date.now());
	const nextAt = nextBannerChangeAt(connection, now);

	useEffect(() => {
		if (nextAt === null) return;
		const timer = setTimeout(() => setNow(Date.now()), Math.max(0, nextAt - Date.now()));
		return () => clearTimeout(timer);
	}, [nextAt]);

	return {
		status: connection.status,
		banner: bannerState(connection, now),
		online: appearsOnline(connection, now),
	};
}
