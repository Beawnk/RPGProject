import { cn } from "cn";
import type { ComponentProps } from "react";
import { splitNumber } from "@/lib/distinctNames";

/**
 * A person's name in one line, cut when it is long. The number that tells two people with the
 * same name apart is never cut (WR-04). `bdi`: a right-to-left name moves nothing around it.
 */
export function SeatName({
	name,
	...props
}: { name: string } & Omit<ComponentProps<"bdi">, "children">) {
	const { base, number } = splitNumber(name);
	return (
		<bdi {...props} className={cn("flex min-w-0", props.className)}>
			<span className="truncate">{base}</span>
			{number && (
				<>
					{
						/* The space is for screen readers and copying; between flex items it is not drawn. */ " "
					}
					<span className="ms-1 shrink-0">{number.trim()}</span>
				</>
			)}
		</bdi>
	);
}
