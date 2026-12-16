import { z } from "./zod";
import { MAX_DISPLAY_NAME_CHARS, MAX_TABLE_NAME_CHARS } from "./limits";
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
export const uuidSchema = z.uuid();

/** ACCS-03: a device is created from a display name only; any other field is rejected. */
export const createDeviceSchema = z.object({ displayName: displayNameSchema }).strict();
export const createTableSchema = z
	.object({ name: tableNameSchema, clientCmdId: clientCmdIdSchema })
	.strict();

export type CreateDeviceInput = z.infer<typeof createDeviceSchema>;
export type CreateTableInput = z.infer<typeof createTableSchema>;
