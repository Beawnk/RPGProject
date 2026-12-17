import type { Seat, TableEvent } from "@rpg/core";
import { strings } from "@/strings";
import { MessageItem } from "./MessageItem";
import { SystemLine } from "./SystemLine";

function seatName(seats: readonly Seat[], seatId: string): string {
	return seats.find((seat) => seat.id === seatId)?.displayName ?? "";
}

/** One feed row. The author's name is always the seat's current name (D-16, UI-SPEC D2). */
export function FeedItem({ event, seats }: { event: TableEvent; seats: readonly Seat[] }) {
	const name = seatName(seats, event.seatId);
	switch (event.type) {
		case "table.created":
			return <SystemLine kind="created" text={strings.feed.created(name)} />;
		case "member.joined":
			return <SystemLine kind="joined" text={strings.feed.joined(name)} />;
		case "narration":
		case "action":
		case "speech":
			return <MessageItem event={{ ...event, type: event.type }} authorName={name} />;
	}
}
