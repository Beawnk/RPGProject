import { UserPlus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InviteDialog } from "@/features/invite/InviteDialog";
import { strings } from "@/strings";

const s = strings.feed;

type EmptyFeedProps = { variant: "gm"; tableId: string; tableName: string } | { variant: "player" };

/**
 * UI-SPEC empty states of the feed, shown below the system lines while the table has no
 * narration, action or speech. The GM gets the shortcut to D1 Convidar; the player learns what
 * to expect and that they can already write.
 */
export function EmptyFeed(props: EmptyFeedProps) {
	return (
		<section className="flex flex-col items-center gap-4 py-12 text-center">
			<h2 className="text-xl font-semibold">
				{props.variant === "gm" ? s.emptyGmTitle : s.emptyPlayerTitle}
			</h2>
			<p className="max-w-[480px] text-muted-foreground">
				{props.variant === "gm" ? s.emptyGmBody : s.emptyPlayerBody}
			</p>
			{props.variant === "gm" && (
				<InviteShortcut tableId={props.tableId} tableName={props.tableName} />
			)}
		</section>
	);
}

function InviteShortcut({ tableId, tableName }: { tableId: string; tableName: string }) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button variant="outline" onClick={() => setOpen(true)}>
				<UserPlus aria-hidden="true" />
				{s.emptyGmInvite}
			</Button>
			<InviteDialog tableId={tableId} tableName={tableName} open={open} onOpenChange={setOpen} />
		</>
	);
}
