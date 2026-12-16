import { describe, expect, it } from "vitest";
import {
	MAX_DISPLAY_NAME_CHARS,
	MAX_TABLE_NAME_CHARS,
	clientCmdIdSchema,
	createDeviceSchema,
	createTableSchema,
	newClientCmdId,
	tableNameSchema,
} from "../src/index";

const fillWith = (byte: number) => (bytes: Uint8Array) => bytes.fill(byte);

describe("createDeviceSchema (ACCS-03)", () => {
	it("accepts only a display name and normalizes it", () => {
		const parsed = createDeviceSchema.safeParse({ displayName: "  Bea \u0000 " });
		expect(parsed.success).toBe(true);
		expect(parsed.data?.displayName).toBe("Bea");
	});

	it("rejects extra fields such as email or password", () => {
		expect(createDeviceSchema.safeParse({ displayName: "Bea", email: "a@b.c" }).success).toBe(
			false,
		);
		expect(createDeviceSchema.safeParse({ displayName: "Bea", password: "x" }).success).toBe(false);
	});

	it("rejects an empty or whitespace-only name", () => {
		expect(createDeviceSchema.safeParse({ displayName: "" }).success).toBe(false);
		expect(createDeviceSchema.safeParse({ displayName: "   \t " }).success).toBe(false);
	});

	it("accepts 32 code points and rejects 33", () => {
		expect(MAX_DISPLAY_NAME_CHARS).toBe(32);
		expect(createDeviceSchema.safeParse({ displayName: "😀".repeat(32) }).success).toBe(true);
		expect(createDeviceSchema.safeParse({ displayName: "a".repeat(33) }).success).toBe(false);
	});
});

describe("tableNameSchema", () => {
	it("accepts 60 code points and rejects 61", () => {
		expect(MAX_TABLE_NAME_CHARS).toBe(60);
		expect(tableNameSchema.safeParse("m".repeat(60)).success).toBe(true);
		expect(tableNameSchema.safeParse("m".repeat(61)).success).toBe(false);
	});
});

describe("createTableSchema", () => {
	it("requires a valid clientCmdId and nothing else", () => {
		const clientCmdId = newClientCmdId(fillWith(7));
		expect(clientCmdId).toHaveLength(22);
		expect(clientCmdIdSchema.safeParse(clientCmdId).success).toBe(true);
		expect(createTableSchema.safeParse({ name: "Mesa", clientCmdId }).success).toBe(true);
		expect(createTableSchema.safeParse({ name: "Mesa", clientCmdId: "short" }).success).toBe(false);
		expect(createTableSchema.safeParse({ name: "Mesa", clientCmdId, extra: 1 }).success).toBe(
			false,
		);
	});
});
