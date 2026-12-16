import { z } from "./zod";

/** Shapes of the API's success responses; the client parses every response with them. */
export const deviceIdentitySchema = z.object({ deviceId: z.string(), displayName: z.string() });
export const createdDeviceSchema = deviceIdentitySchema.extend({ token: z.string() });
export const createdTableSchema = z.object({ tableId: z.string() });

export type DeviceIdentity = z.infer<typeof deviceIdentitySchema>;
export type CreatedDevice = z.infer<typeof createdDeviceSchema>;
export type CreatedTable = z.infer<typeof createdTableSchema>;

/** A schema that parses an unknown value into T (lets clients type API parsers without zod). */
export type Schema<T> = z.ZodType<T>;
