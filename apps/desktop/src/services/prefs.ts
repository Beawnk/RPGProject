import { platform } from "@/platform";

/** Non-secret client state, scoped by server host like the token (D-13 last opened table). */
function lastTableKey(): string {
	return `rpg.lastTableId@${platform.serverHost()}`;
}

/** tableId → when this device last opened it (ms), for the "Minhas mesas" order. */
function lastOpenedKey(): string {
	return `rpg.lastOpenedAt@${platform.serverHost()}`;
}

export function getLastTableId(): string | null {
	return localStorage.getItem(lastTableKey());
}

export function setLastTableId(tableId: string): void {
	localStorage.setItem(lastTableKey(), tableId);
}

export function clearLastTableId(): void {
	localStorage.removeItem(lastTableKey());
}

/** Never throws: a missing or damaged entry reads as "no table opened yet". */
export function getLastOpenedMap(): Record<string, number> {
	const raw = localStorage.getItem(lastOpenedKey());
	if (!raw) return {};
	try {
		const parsed: unknown = JSON.parse(raw);
		if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
		const map: Record<string, number> = {};
		for (const [tableId, at] of Object.entries(parsed)) {
			if (typeof at === "number" && Number.isFinite(at)) map[tableId] = at;
		}
		return map;
	} catch {
		return {};
	}
}

/** D-13: remembers when the table was opened and makes it the table the app reopens. */
export function markOpened(tableId: string, now: number): void {
	const map = getLastOpenedMap();
	map[tableId] = now;
	localStorage.setItem(lastOpenedKey(), JSON.stringify(map));
	setLastTableId(tableId);
}
