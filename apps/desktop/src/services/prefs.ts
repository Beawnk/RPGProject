import { platform } from "@/platform";

/** Non-secret client state, scoped by server host like the token (D-13 last opened table). */
function lastTableKey(): string {
	return `rpg.lastTableId@${platform.serverHost()}`;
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
