import { randomBase64Url } from "@rpg/core";

/** Opaque device token: 32 random bytes, base64url. Only its SHA-256 hash is stored. */
export function newDeviceToken(): string {
	return randomBase64Url(32, (bytes) => crypto.getRandomValues(bytes));
}

/** Hex SHA-256 of the token, used as the lookup key in Directory.devices.token_hash. */
export async function hashToken(token: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
