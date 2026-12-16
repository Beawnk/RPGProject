/** Fills the given buffer with random bytes (crypto.getRandomValues in every runtime). */
export type FillRandom = (bytes: Uint8Array<ArrayBuffer>) => Uint8Array;

const BASE64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** Encodes `byteLength` random bytes as base64url without padding. Randomness is injected. */
export function randomBase64Url(byteLength: number, fill: FillRandom): string {
	const bytes = fill(new Uint8Array(byteLength));
	let out = "";
	let i = 0;
	for (; i + 2 < bytes.length; i += 3) {
		const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
		out +=
			BASE64URL[(n >> 18) & 63]! +
			BASE64URL[(n >> 12) & 63]! +
			BASE64URL[(n >> 6) & 63]! +
			BASE64URL[n & 63]!;
	}
	const rest = bytes.length - i;
	if (rest === 1) {
		const n = bytes[i]! << 16;
		out += BASE64URL[(n >> 18) & 63]! + BASE64URL[(n >> 12) & 63]!;
	} else if (rest === 2) {
		const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8);
		out += BASE64URL[(n >> 18) & 63]! + BASE64URL[(n >> 12) & 63]! + BASE64URL[(n >> 6) & 63]!;
	}
	return out;
}

/** Id the client attaches to a command so a retry never creates a second row (22 chars). */
export function newClientCmdId(fill: FillRandom): string {
	return randomBase64Url(16, fill);
}
