import { useEffect, useState } from "react";

/**
 * "Now" for the day labels, refreshed at the next local midnight so "Hoje"/"Ontem" stay right
 * through a session that crosses midnight with the table open.
 */
export function useNow(): number {
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const midnight = new Date(now);
		midnight.setHours(24, 0, 0, 0);
		const id = setTimeout(() => setNow(Date.now()), midnight.getTime() - Date.now() + 1000);
		return () => clearTimeout(id);
	}, [now]);
	return now;
}
