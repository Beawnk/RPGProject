import type { MyTable } from "@rpg/core";

/**
 * S4 order (approved 2026-12-15): tables this device opened, the most recent opening first;
 * then the ones never opened here, the most recent join first. Pure, does not touch the input.
 */
export function orderMyTables(
	tables: readonly MyTable[],
	lastOpened: Readonly<Record<string, number>>,
): MyTable[] {
	const openedAt = (table: MyTable) => lastOpened[table.tableId];
	return [...tables].sort((a, b) => {
		const aOpened = openedAt(a);
		const bOpened = openedAt(b);
		if (aOpened !== undefined && bOpened !== undefined) return bOpened - aOpened;
		if (aOpened !== undefined) return -1;
		if (bOpened !== undefined) return 1;
		return b.joinedAt - a.joinedAt;
	});
}
