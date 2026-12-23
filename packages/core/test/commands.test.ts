import { describe, expect, it } from "vitest";
import {
	MAX_DISPLAY_NAME_CHARS,
	MAX_TABLE_NAME_CHARS,
	clientCmdIdSchema,
	createDeviceSchema,
	createTableSchema,
	myTablesSchema,
	newClientCmdId,
	renameDeviceSchema,
	tableNameSchema,
	uuidSchema,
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

	it("rejects a name made only of invisible characters (IN-01)", () => {
		for (const displayName of ["\u200b", "\u202e\u2066", "\u200d"]) {
			expect(createDeviceSchema.safeParse({ displayName }).success).toBe(false);
		}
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

describe("renameDeviceSchema (D-04)", () => {
	it("accepts a display name and normalizes it like createDeviceSchema", () => {
		const parsed = renameDeviceSchema.safeParse({ displayName: "  Bia \u0007 " });
		expect(parsed.success).toBe(true);
		expect(parsed.data?.displayName).toBe("Bia");
	});

	it("rejects extra keys", () => {
		expect(renameDeviceSchema.safeParse({ displayName: "Bia", deviceId: "x" }).success).toBe(false);
	});

	it("rejects an empty or too long name", () => {
		expect(renameDeviceSchema.safeParse({ displayName: "  " }).success).toBe(false);
		expect(renameDeviceSchema.safeParse({ displayName: "a".repeat(33) }).success).toBe(false);
	});
});

describe("myTablesSchema (D-06)", () => {
	it("parses a list of memberships with their role", () => {
		const parsed = myTablesSchema.safeParse({
			tables: [{ tableId: "t1", tableName: "A Sala Escura", role: "gm", joinedAt: 1 }],
			moved: [],
		});
		expect(parsed.success).toBe(true);
	});

	it("needs the list of tables whose seat went to another device (Phase 2 D-22)", () => {
		const moved = [{ tableId: "t2", tableName: "Outra Mesa", movedAt: 5 }];
		expect(myTablesSchema.parse({ tables: [], moved })).toEqual({ tables: [], moved });
		expect(myTablesSchema.safeParse({ tables: [] }).success).toBe(false);
		const noTime = [{ tableId: "t2", tableName: "Outra Mesa" }];
		expect(myTablesSchema.safeParse({ tables: [], moved: noTime }).success).toBe(false);
	});

	it("rejects an unknown role", () => {
		const parsed = myTablesSchema.safeParse({
			tables: [{ tableId: "t1", tableName: "Mesa", role: "admin", joinedAt: 1 }],
			moved: [],
		});
		expect(parsed.success).toBe(false);
	});
});

describe("uuidSchema (CR-01)", () => {
	it("accepts a UUID in any case and returns it in lower case", () => {
		const id = "6f9619ff-8b86-4011-b42d-00c04fc964ff";
		expect(uuidSchema.parse(id)).toBe(id);
		expect(uuidSchema.parse(id.toUpperCase())).toBe(id);
	});

	it("rejects anything that is not a UUID", () => {
		expect(uuidSchema.safeParse("nao-e-uuid").success).toBe(false);
	});
});
