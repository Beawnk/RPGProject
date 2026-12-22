import { Fragment } from "react";
import type { TextPart } from "./labels";

/** Draws a sentence with every name inside a `bdi` (IN-01). */
export function TextParts({ parts }: { parts: readonly TextPart[] }) {
	return parts.map((part, index) =>
		typeof part === "string" ? (
			<Fragment key={index}>{part}</Fragment>
		) : (
			<bdi key={index}>{part.name}</bdi>
		),
	);
}
