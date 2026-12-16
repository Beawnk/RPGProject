import type { Context } from "hono";
import { httpStatusFor, type ErrorCode, type Result } from "@rpg/core";

type SuccessStatus = 200 | 201;

/** Maps a Result to the API's only two shapes: the value, or `{ error: ErrorCode }`. */
export function respond<T>(
	c: Context,
	result: Result<T>,
	successStatus: SuccessStatus = 200,
): Response {
	if (result.ok) return c.json(result.value as object, successStatus);
	return errorResponse(c, result.error);
}

export function errorResponse(c: Context, code: ErrorCode): Response {
	return c.json({ error: code }, httpStatusFor(code));
}

/** Reads a JSON body without throwing: invalid JSON is just `undefined` (→ invalid_input). */
export async function readJson(c: Context): Promise<unknown> {
	try {
		return await c.req.json();
	} catch {
		return undefined;
	}
}
