import { platform } from "@/platform";

/**
 * D-06: whether this person wants the ornaments, on this device. No server host in the key: the
 * choice is not about one server.
 */
const ORNAMENTS_KEY = "rpg.ornaments";

/** Only the exact text "off" means off: missing, damaged or out of reach reads as on. */
export function getOrnaments(): boolean {
	try {
		return localStorage.getItem(ORNAMENTS_KEY) !== "off";
	} catch {
		return true;
	}
}

/** Best effort: without storage the choice lasts until the app closes, and nothing is said. */
export function setOrnaments(on: boolean): void {
	try {
		localStorage.setItem(ORNAMENTS_KEY, on ? "on" : "off");
	} catch {
		// What is on screen does not depend on the write.
	}
}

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

/** UI-SPEC "Contador na aba": the GM's seen whispers, per table and session, on this device only. */
function seenWhispersKey(): string {
	return `rpg.seenWhispers@${platform.serverHost()}`;
}

/**
 * What was seen of one session's whispers: every seq up to `through` (the list was read to its
 * end), and above it the `seqs` reached one by one with "Ver". Only numbers, never text.
 */
export interface SeenWhispers {
	through: number;
	seqs: number[];
}

export type SeenAddition = { through?: number; seqs?: readonly number[] };

export const NOTHING_SEEN: SeenWhispers = { through: 0, seqs: [] };

/** `seen` plus what was just seen; the same object when that adds nothing. */
export function addSeen(seen: SeenWhispers, { through = 0, seqs = [] }: SeenAddition) {
	const last = Math.max(seen.through, through);
	const added = seqs.filter((seq) => seq > last && !seen.seqs.includes(seq));
	if (last === seen.through && added.length === 0) return seen;
	const above = [...new Set([...seen.seqs, ...added])].filter((seq) => seq > last);
	return { through: last, seqs: above.sort((a, b) => a - b) };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const isSeq = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0;

/** The stored tables, or none when the entry is missing, damaged or out of reach. */
function readSeenTables(): Record<string, unknown> {
	try {
		const parsed: unknown = JSON.parse(localStorage.getItem(seenWhispersKey()) ?? "{}");
		return isRecord(parsed) ? parsed : {};
	} catch {
		return {};
	}
}

/** Never throws: what cannot be read counts as not seen. */
export function getSeenWhispers(tableId: string, chapterNumber: number): SeenWhispers {
	const table = readSeenTables()[tableId];
	const record = isRecord(table) ? table[String(chapterNumber)] : null;
	if (!isRecord(record)) return NOTHING_SEEN;
	const through = isSeq(record.through) ? record.through : 0;
	const seqs = Array.isArray(record.seqs) ? record.seqs.filter(isSeq) : [];
	return addSeen({ through, seqs: [] }, { seqs });
}

/** Best effort: a full or blocked storage keeps nothing and says nothing. */
export function markWhispersSeen(
	tableId: string,
	chapterNumber: number,
	added: SeenAddition,
): void {
	const tables = readSeenTables();
	const table = tables[tableId];
	tables[tableId] = {
		...(isRecord(table) ? table : {}),
		[chapterNumber]: addSeen(getSeenWhispers(tableId, chapterNumber), added),
	};
	try {
		localStorage.setItem(seenWhispersKey(), JSON.stringify(tables));
	} catch {
		// The counter on screen does not depend on the write.
	}
}
