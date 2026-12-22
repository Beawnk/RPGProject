import type { TableEvent } from "@rpg/core";
import { Footprints, MessageCircle, ScrollText, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { initials } from "@/lib/initials";
import { strings } from "@/strings";
import { AuthorName, HeaderDot, MessageHeader } from "./MessageHeader";
import { MessageTime } from "./MessageTime";

type MessageEvent = TableEvent & { type: "narration" | "action" | "speech" };

/**
 * Text of every message (D-10, UI-SPEC "Texto longo"): a React text node, never HTML, line
 * breaks kept, and `overflow-wrap: anywhere` so a long word or URL wraps inside the column.
 */
const BODY = "text-base whitespace-pre-wrap wrap-anywhere text-foreground";

/** Icon + written label: the type is never told by color alone (UI-SPEC). */
function TypeLabel({
	icon: Icon,
	label,
	className,
}: {
	icon: LucideIcon;
	label: string;
	className: string;
}) {
	return (
		<span className={`inline-flex items-center gap-1 ${className}`}>
			<Icon className="size-4 shrink-0" aria-hidden="true" />
			<span>{label}</span>
		</span>
	);
}

/** Player row (action and speech): 32px avatar with initials, then the message column. */
function PlayerRow({ authorName, children }: { authorName: string; children: ReactNode }) {
	return (
		<article className="flex gap-2">
			<Avatar aria-hidden="true">
				<AvatarFallback className="bg-secondary text-sm font-semibold text-foreground">
					{initials(authorName)}
				</AvatarFallback>
			</Avatar>
			<div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
		</article>
	);
}

/**
 * A narration, action or speech in the feed (UI-SPEC "Anatomia do feed", D-08/D-09). The three
 * differ by layout (wide block × avatar row × balloon), icon and written label; the type color
 * only paints the 16px icon, the 14px label and the action's 2px rule. The author is the seat's
 * current display name (D-07).
 */
export function MessageItem({ event, authorName }: { event: MessageEvent; authorName: string }) {
	switch (event.type) {
		case "narration":
			return (
				<article className="flex flex-col gap-1 rounded-lg bg-card px-6 py-4">
					<MessageHeader>
						<TypeLabel
							icon={ScrollText}
							label={strings.feed.narration}
							className="font-semibold text-feed-narration"
						/>
						<HeaderDot />
						<AuthorName name={authorName} />
						<HeaderDot />
						<MessageTime createdAt={event.createdAt} />
					</MessageHeader>
					<p className={`font-narration ${BODY}`}>{event.body}</p>
				</article>
			);
		case "action":
			return (
				<PlayerRow authorName={authorName}>
					<MessageHeader>
						<AuthorName name={authorName} />
						<HeaderDot />
						<TypeLabel icon={Footprints} label={strings.feed.action} className="text-feed-action" />
						<HeaderDot />
						<MessageTime createdAt={event.createdAt} />
					</MessageHeader>
					<p className={`border-l-2 border-feed-action pl-2 italic ${BODY}`}>{event.body}</p>
				</PlayerRow>
			);
		case "speech":
			return (
				<PlayerRow authorName={authorName}>
					<MessageHeader>
						<AuthorName name={authorName} />
						<HeaderDot />
						<TypeLabel
							icon={MessageCircle}
							label={strings.feed.speech}
							className="text-feed-speech"
						/>
						<HeaderDot />
						<MessageTime createdAt={event.createdAt} />
					</MessageHeader>
					{/* Curly quotes come from CSS and are never part of the stored text (UI-SPEC). */}
					<p
						className={`w-fit max-w-full rounded-lg bg-secondary px-4 py-2 before:content-['“'] after:content-['”'] ${BODY}`}
					>
						{event.body}
					</p>
				</PlayerRow>
			);
	}
}
