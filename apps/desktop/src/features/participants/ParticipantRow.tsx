import { cn } from "cn";
import { SeatName } from "@/components/SeatName";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { initials } from "@/lib/initials";
import { strings } from "@/strings";
import type { ParticipantView } from "./order";

const s = strings.participants;

/**
 * One seat in the participants list (UI-SPEC "Participantes", D-15): 44px row, 32px avatar
 * with an 8px presence dot. Offline dims the avatar and the dot, but the name only changes to
 * the muted color (no opacity on text, so it keeps 4.5:1 contrast).
 */
export function ParticipantRow({ participant }: { participant: ParticipantView }) {
	const { displayName, role, online, isMe } = participant;
	return (
		<li
			className="relative flex h-11 items-center gap-2"
			data-online={online ? "true" : "false"}
			data-testid="participant-row"
		>
			<span className="relative shrink-0" aria-hidden="true">
				<Avatar className={cn(!online && "opacity-50")} data-testid="participant-avatar">
					<AvatarFallback className="bg-secondary text-sm font-semibold text-foreground">
						{initials(displayName)}
					</AvatarFallback>
				</Avatar>
				<span
					data-testid="presence-dot"
					className={cn(
						"absolute right-0 bottom-0 size-2 rounded-full ring-2 ring-sidebar",
						online ? "bg-presence-online" : "border-2 border-muted-foreground bg-sidebar",
					)}
				/>
			</span>
			<span className="sr-only">
				{s.rowLabel(isMe ? `${displayName}${s.you}` : displayName, role, online)}
			</span>
			<span
				aria-hidden="true"
				className={cn(
					"flex min-w-0 flex-1 text-sm",
					online ? "text-foreground" : "text-muted-foreground",
				)}
				title={displayName}
			>
				<SeatName name={displayName} />
				{isMe && <span className="shrink-0 whitespace-pre text-muted-foreground">{s.you}</span>}
			</span>
		</li>
	);
}
