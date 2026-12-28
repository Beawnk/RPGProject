import type { Chapter } from "@rpg/core";
import { strings } from "@/strings";

/**
 * pt-BR dates and numbers (UI-SPEC: Intl only, no date library). Adapted from the Work vault
 * util Utils/js/formatDate.js without its fixed time zone: the device's own zone applies, so
 * "Vale até 22 de dezembro às 14:30" is the friend's local time.
 */
const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const dayMonth = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" });
const dayMonthYear = new Intl.DateTimeFormat("pt-BR", {
	day: "numeric",
	month: "long",
	year: "numeric",
});
const number = new Intl.NumberFormat("pt-BR");
const names = new Intl.ListFormat("pt-BR", { type: "conjunction" });

/** "14:30" */
export function formatTime(ts: number): string {
	return time.format(ts);
}

/** "22 de dezembro" */
export function formatDayMonth(ts: number): string {
	return dayMonth.format(ts);
}

/** "12 de dezembro, 20:00": session lines (built from parts, like formatFullDateTime). */
export function formatDayMonthTime(ts: number): string {
	return `${dayMonth.format(ts)}, ${time.format(ts)}`;
}

/** "15 de dezembro de 2026, 14:32" (built from parts: ICU versions differ on the joiner). */
export function formatFullDateTime(ts: number): string {
	return `${dayMonthYear.format(ts)}, ${time.format(ts)}`;
}

/** "8.000" */
export function formatNumber(n: number): string {
	return number.format(n);
}

/** "Marina", "Marina e Bia", "Marina, Bia e Caio" */
export function formatNameList(list: readonly string[]): string {
	return names.format(list);
}

/**
 * formatNameList in parts: each name apart from the commas and the "e", so the screen can isolate
 * it. `first` and `last` open and close the list with something that is not a name ("você", "o
 * mestre").
 */
export function nameListParts(
	list: readonly string[],
	first?: string,
	last?: string,
): (string | { name: string })[] {
	const before = first === undefined ? [] : [first];
	const after = last === undefined ? [] : [last];
	let index = -before.length;
	return names.formatToParts([...before, ...list, ...after]).map(({ type, value }) => {
		if (type === "literal") return value;
		const isName = index >= 0 && index < list.length;
		index += 1;
		return isName ? { name: value } : value;
	});
}

function startOfDay(ts: number): number {
	const date = new Date(ts);
	date.setHours(0, 0, 0, 0);
	return date.getTime();
}

/** Feed day divider: "Hoje", "Ontem", "12 de dezembro", or with the year when it is not this year. */
export function dayLabel(ts: number, now: number): string {
	const day = startOfDay(ts);
	const today = startOfDay(now);
	if (day === today) return strings.feed.today;
	const yesterday = new Date(today);
	yesterday.setDate(yesterday.getDate() - 1);
	if (day === yesterday.getTime()) return strings.feed.yesterday;
	return new Date(ts).getFullYear() === new Date(now).getFullYear()
		? formatDayMonth(ts)
		: dayMonthYear.format(ts);
}

/**
 * When a session happened, for its row in the list, in the device's calendar days: "aberta desde
 * 12 de dezembro", "14 de dezembro", "12 a 14 de dezembro", "30 de novembro a 2 de dezembro". The
 * year shows only when it is not the current one.
 */
export function formatChapterDates(
	{ openedAt, closedAt }: Pick<Chapter, "openedAt" | "closedAt">,
	now: number,
): string {
	const s = strings.chapterList;
	const day = (ts: number, currentYear: number) =>
		(new Date(ts).getFullYear() === currentYear ? dayMonth : dayMonthYear).format(ts);
	const thisYear = new Date(now).getFullYear();
	if (closedAt === null) return s.openSince(day(openedAt, thisYear));

	const end = day(closedAt, thisYear);
	if (startOfDay(openedAt) === startOfDay(closedAt)) return end;
	const [from, to] = [new Date(openedAt), new Date(closedAt)];
	const sameYear = from.getFullYear() === to.getFullYear();
	if (sameYear && from.getMonth() === to.getMonth()) return s.range(String(from.getDate()), end);
	// The end's year, when written, already speaks for a start in the same year.
	return s.range(day(openedAt, sameYear ? to.getFullYear() : thisYear), end);
}
