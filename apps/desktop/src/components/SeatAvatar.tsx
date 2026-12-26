import { cn } from "cn";
import type { ComponentProps } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { avatarTone, type AvatarTone } from "@/lib/avatarTone";
import { initials } from "@/lib/initials";
import { useAppSelector } from "@/store/hooks";

/** Full class names: Tailwind does not see a name built from pieces. */
const TONE_CLASSES: Record<AvatarTone, string> = {
	1: "bg-avatar-1 text-avatar-1-ink",
	2: "bg-avatar-2 text-avatar-2-ink",
	3: "bg-avatar-3 text-avatar-3-ink",
	4: "bg-avatar-4 text-avatar-4-ink",
	5: "bg-avatar-5 text-avatar-5-ink",
	6: "bg-avatar-6 text-avatar-6-ink",
	7: "bg-avatar-7 text-avatar-7-ink",
};

/**
 * The avatar of a seat (UI-SPEC "Avatares", D-14): the initials on the color of the seat, the same
 * for everybody at the table. It selects the number and not the seat list, so a message is drawn
 * again only when its own color changes. The color only reinforces who it is: whoever draws the
 * avatar also writes the name.
 */
export function SeatAvatar({
	seatId,
	name,
	...props
}: { seatId: string; name: string } & Omit<ComponentProps<typeof Avatar>, "children">) {
	const tone = useAppSelector((state) => avatarTone(state.table.seats, seatId));
	return (
		<Avatar {...props}>
			<AvatarFallback
				className={cn(
					"text-sm font-semibold inset-ring-3 inset-ring-avatar-edge",
					TONE_CLASSES[tone],
				)}
			>
				{initials(name)}
			</AvatarFallback>
		</Avatar>
	);
}
