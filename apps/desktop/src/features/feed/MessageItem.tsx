import type { CurrentEvent } from "@rpg/core";
import { Footprints, MessageCircle, ScrollText, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { SeatAvatar } from "@/components/SeatAvatar";
import { EditedMark } from "@/features/edit/EditedMark";
import { MessageText } from "@/features/edit/MessageText";
import { WhisperFrame } from "@/features/whisper/WhisperFrame";
import { strings } from "@/strings";
import { MessageActions } from "./MessageActions";
import { MessageArticle } from "./MessageArticle";
import { AuthorName, HeaderDot, MessageHeader } from "./MessageHeader";
import { MessageTime } from "./MessageTime";

type MessageEvent = CurrentEvent & { type: "narration" | "action" | "speech" };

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

/** What every message has at the end of its header: the time, the mark of an edit, its actions. */
function HeaderEnd({ event }: { event: MessageEvent }) {
	return (
		<>
			<MessageTime createdAt={event.createdAt} />
			<EditedMark event={event} />
			<MessageActions event={event} />
		</>
	);
}

/**
 * GM's narration: a wide block. For the table it has a frame, drawn inside so nothing moves, and a
 * glow; a whisper draws its dashed outline on the block itself, in place of both (D-01).
 */
function NarrationBlock({ event, children }: { event: MessageEvent; children: ReactNode }) {
	const block = "bg-card px-6 py-4";
	return event.audience.kind === "whisper" ? (
		<WhisperFrame event={event} className={block}>
			{children}
		</WhisperFrame>
	) : (
		<MessageArticle
			className={`flex flex-col gap-1 rounded-lg inset-ring-3 inset-ring-frame shadow-(--glow-narration) ${block}`}
		>
			{children}
		</MessageArticle>
	);
}

/**
 * Player row (action and speech): 32px avatar with initials, then the message column. A whisper
 * has the whole row inside the outline.
 */
function PlayerRow({
	event,
	authorName,
	children,
}: {
	event: MessageEvent;
	authorName: string;
	children: ReactNode;
}) {
	const row = (
		<>
			<SeatAvatar seatId={event.seatId} name={authorName} aria-hidden="true" />
			<div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
		</>
	);
	return event.audience.kind === "whisper" ? (
		<WhisperFrame event={event} className="p-2">
			<div className="flex gap-2">{row}</div>
		</WhisperFrame>
	) : (
		<MessageArticle className="flex gap-2">{row}</MessageArticle>
	);
}

/**
 * A narration, action or speech in the feed (UI-SPEC "Anatomia do feed", D-08/D-09). The three
 * differ by layout (wide block × avatar row × balloon), icon and written label; the type color
 * only paints the 16px icon, the 14px label and the action's 2px dotted rule. The author is the seat's
 * current display name (D-07). A whisper keeps all of it, inside WhisperFrame (Phase 2 D-03), also
 * while its author edits it (FEED-05).
 */
export function MessageItem({ event, authorName }: { event: MessageEvent; authorName: string }) {
	switch (event.type) {
		case "narration":
			return (
				<NarrationBlock event={event}>
					<MessageHeader>
						<TypeLabel
							icon={ScrollText}
							label={strings.feed.narration}
							className="font-semibold text-feed-narration"
						/>
						<HeaderDot />
						<AuthorName name={authorName} />
						<HeaderDot />
						<HeaderEnd event={event} />
					</MessageHeader>
					<MessageText event={event} className="font-narration text-base" />
				</NarrationBlock>
			);
		case "action":
			return (
				<PlayerRow event={event} authorName={authorName}>
					<MessageHeader>
						<AuthorName name={authorName} />
						<HeaderDot />
						<TypeLabel icon={Footprints} label={strings.feed.action} className="text-feed-action" />
						<HeaderDot />
						<HeaderEnd event={event} />
					</MessageHeader>
					<MessageText
						event={event}
						className="border-l-2 border-dotted border-feed-action pl-2 text-base italic"
					/>
				</PlayerRow>
			);
		case "speech":
			return (
				<PlayerRow event={event} authorName={authorName}>
					<MessageHeader>
						<AuthorName name={authorName} />
						<HeaderDot />
						<TypeLabel
							icon={MessageCircle}
							label={strings.feed.speech}
							className="text-feed-speech"
						/>
						<HeaderDot />
						<HeaderEnd event={event} />
					</MessageHeader>
					{/* Curly quotes come from CSS and are never part of the stored text (UI-SPEC). */}
					<MessageText
						event={event}
						className="w-fit max-w-full rounded-(--radius-bubble) bg-bubble px-4 py-2 text-base shadow-(--shadow-bubble) before:content-['“'] after:content-['”']"
					/>
				</PlayerRow>
			);
	}
}
