import { isTextBlock, type CurrentEvent, type TextBlockType } from "@rpg/core";
import { Footprints, MessageCircle, ScrollText, type LucideIcon } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { SeatAvatar } from "@/components/SeatAvatar";
import { EditedMark } from "@/features/edit/EditedMark";
import { MessageText } from "@/features/edit/MessageText";
import { Citation } from "@/features/reply/Citation";
import { WhisperFrame } from "@/features/whisper/WhisperFrame";
import { strings } from "@/strings";
import { MessageActions } from "./MessageActions";
import { MessageArticle } from "./MessageArticle";
import { AuthorName, HeaderDot, MessageHeader } from "./MessageHeader";
import { MessageTime } from "./MessageTime";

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
function HeaderEnd({ event }: { event: CurrentEvent }) {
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
function NarrationBlock({ event, children }: { event: CurrentEvent; children: ReactNode }) {
	const block = "bg-card px-6 py-4";
	return event.audience.kind === "whisper" ? (
		<WhisperFrame event={event} className={block}>
			{children}
		</WhisperFrame>
	) : (
		<MessageArticle
			event={event}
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
	event: CurrentEvent;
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
		<MessageArticle event={event} className="flex gap-2">
			{row}
		</MessageArticle>
	);
}

/** How the header names what a player wrote. */
const PLAYER_LABEL: Partial<Record<TextBlockType, Parameters<typeof TypeLabel>[0]>> = {
	action: { icon: Footprints, label: strings.feed.action, className: "text-feed-action" },
	speech: { icon: MessageCircle, label: strings.feed.speech, className: "text-feed-speech" },
};

/**
 * A message of the story in the feed (UI-SPEC "Anatomia do feed", D-08/D-09): the GM's narration in
 * a wide block, everything else in a player's row. The types differ by layout (wide block × avatar
 * row × balloon), icon and written label; the type color only paints the 16px icon, the 14px label
 * and the action's 2px dotted rule. BlockList draws the text of each block. The author is the
 * seat's current display name (D-07). A whisper keeps all of it, inside WhisperFrame (Phase 2
 * D-03), also while its author edits it (FEED-05). A message of several blocks has one header,
 * which lists the types it has, once each, in the order they appear (Phase 2.1 UI-SPEC). What it
 * answers comes right after the header (Citation), also while the message is edited.
 */
export function MessageItem({ event, authorName }: { event: CurrentEvent; authorName: string }) {
	const type = event.blocks[0]?.type;
	if (type === "narration") {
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
				<Citation event={event} />
				<MessageText event={event} />
			</NarrationBlock>
		);
	}
	const types = [...new Set(event.blocks.filter(isTextBlock).map((block) => block.type))];
	return (
		<PlayerRow event={event} authorName={authorName}>
			<MessageHeader>
				<AuthorName name={authorName} />
				<HeaderDot />
				{types.map((kind) => {
					const label = PLAYER_LABEL[kind];
					return (
						label && (
							<Fragment key={kind}>
								<TypeLabel {...label} />
								<HeaderDot />
							</Fragment>
						)
					);
				})}
				<HeaderEnd event={event} />
			</MessageHeader>
			<Citation event={event} />
			<MessageText event={event} />
		</PlayerRow>
	);
}
