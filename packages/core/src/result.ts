import type { ErrorCode } from "./errors";

/** Every Durable Object RPC method returns a Result: no custom errors are thrown across RPC. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: ErrorCode };

export function ok<T>(value: T): Result<T> {
	return { ok: true, value };
}

export function fail<T = never>(error: ErrorCode): Result<T> {
	return { ok: false, error };
}
