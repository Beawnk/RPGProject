import { z } from "./zod";
import { MAX_DISPLAY_NAME_CHARS, MAX_TABLE_NAME_CHARS } from "./limits";
import { roleSchema } from "./seats";
import { countChars, normalizeName } from "./text";

function boundedName(max: number) {
	return z
		.string()
		.transform(normalizeName)
		.refine((name) => {
			const length = countChars(name);
			return length >= 1 && length <= max;
		});
}

export const displayNameSchema = boundedName(MAX_DISPLAY_NAME_CHARS);
export const tableNameSchema = boundedName(MAX_TABLE_NAME_CHARS);
export const clientCmdIdSchema = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/);
/**
 * CR-01: ids are canonical lower case (crypto.randomUUID). Durable Object names are
 * case-sensitive, so an upper-case spelling would otherwise address a second, empty object.
 */
export const uuidSchema = z.uuid().transform((id) => id.toLowerCase());

/** ACCS-03: a device is created from a display name only; any other field is rejected. */
export const createDeviceSchema = z.object({ displayName: displayNameSchema }).strict();
export const createTableSchema = z
	.object({ name: tableNameSchema, clientCmdId: clientCmdIdSchema })
	.strict();

/** D-04: renaming the device takes the same normalized, bounded name; nothing else. */
export const renameDeviceSchema = z.object({ displayName: displayNameSchema }).strict();

/** D-06: one membership of the authenticated device, as GET /api/me/tables lists it. */
export const myTableSchema = z.object({
	tableId: z.string(),
	tableName: z.string(),
	role: roleSchema,
	joinedAt: z.number(),
});
/** Phase 2 D-22: a table of the authenticated device whose seat went to another one. */
export const movedTableSchema = z.object({
	tableId: z.string(),
	tableName: z.string(),
	movedAt: z.number(),
});
export const myTablesSchema = z.object({
	tables: myTableSchema.array(),
	moved: movedTableSchema.array(),
});

export type CreateDeviceInput = z.infer<typeof createDeviceSchema>;
export type CreateTableInput = z.infer<typeof createTableSchema>;
export type RenameDeviceInput = z.infer<typeof renameDeviceSchema>;
export type MyTable = z.infer<typeof myTableSchema>;
export type MovedTable = z.infer<typeof movedTableSchema>;
export type MyTables = z.infer<typeof myTablesSchema>;
