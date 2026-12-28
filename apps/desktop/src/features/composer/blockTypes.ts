import type { Channel, Role, TextBlockType } from "@rpg/core";
import { Footprints, MessageCircle, type LucideIcon } from "lucide-react";
import type { PlayerBlockType } from "@/store/composerSlice";
import { strings } from "@/strings";

const s = strings.composer;

/** How each type a person picks is drawn: its name, its icon and the color of both. */
export const PLAYER_TYPES: Record<
	PlayerBlockType,
	{ label: string; icon: LucideIcon; color: string }
> = {
	action: {
		label: s.action,
		icon: Footprints,
		color: "text-feed-action hover:text-feed-action",
	},
	speech: {
		label: s.speech,
		icon: MessageCircle,
		color: "text-feed-speech hover:text-feed-speech",
	},
};

/** What each box asks for, by the type of its block. */
export const PLACEHOLDERS: Record<TextBlockType, string> = {
	narration: s.gmPlaceholder,
	action: s.actionPlaceholder,
	speech: s.speechPlaceholder,
	ooc: strings.conversation.placeholder,
};

const PLAYER_STORY: readonly PlayerBlockType[] = ["action", "speech"];

/**
 * The types the "+" offers to this seat in this composer (Phase 2.1 UI-SPEC, 'O "+"'). An empty
 * list draws no "+": the GM narrates in one block, and so does everybody in the Conversa. Phase 3
 * adds the roll here.
 */
export function addableTypes(role: Role | undefined, channel: Channel): readonly PlayerBlockType[] {
	return channel === "story" && role === "player" ? PLAYER_STORY : [];
}

/**
 * The type of the one block of an untouched composer. A player gets the first type of the last
 * message sent at this table (D-08), "Ação" the first time.
 */
export function openingType(
	role: Role | undefined,
	channel: Channel,
	lastFirstType: PlayerBlockType | undefined,
): TextBlockType {
	if (channel === "conversation") return "ooc";
	if (role === "gm") return "narration";
	return lastFirstType ?? "action";
}
