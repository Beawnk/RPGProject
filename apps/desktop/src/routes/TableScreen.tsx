import { can, type Seat, type TableEvent } from "@rpg/core";
import { UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SystemLine } from "@/features/feed/SystemLine";
import { InviteDialog } from "@/features/invite/InviteDialog";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { openTable } from "@/store/tableSlice";
import { strings } from "@/strings";

function seatName(seats: readonly Seat[], seatId: string): string {
	return seats.find((seat) => seat.id === seatId)?.displayName ?? "";
}

/** One feed row. The author's name is always the seat's current name (D-16, UI-SPEC D2). */
function FeedItem({ event, seats }: { event: TableEvent; seats: readonly Seat[] }) {
	const name = seatName(seats, event.seatId);
	if (event.type === "table.created") {
		return <SystemLine kind="created" text={strings.feed.created(name)} />;
	}
	if (event.type === "member.joined") {
		return <SystemLine kind="joined" text={strings.feed.joined(name)} />;
	}
	return null;
}

/** S5 Mesa, minimal: header with the table name and the feed read from the server. */
export function TableScreen() {
	const { tableId = "" } = useParams();
	const dispatch = useAppDispatch();
	const { table, seats, events, status, errorCode, mySeatId } = useAppSelector(
		(state) => state.table,
	);
	const [inviteOpen, setInviteOpen] = useState(false);
	const mySeat = seats.find((seat) => seat.id === mySeatId);
	const canInvite = mySeat !== undefined && can(mySeat, "invite:manage");

	useEffect(() => {
		void dispatch(openTable(tableId));
	}, [dispatch, tableId]);

	const notFound = errorCode === "not_member" || errorCode === "table_not_found";

	return (
		<div className="flex h-svh flex-col">
			<header className="flex h-14 shrink-0 items-center gap-2 border-b bg-card px-4">
				<h1 className="min-w-0 flex-1 truncate text-xl font-semibold" title={table?.name}>
					{table?.name}
				</h1>
				{canInvite && (
					<Button variant="outline" onClick={() => setInviteOpen(true)}>
						<UserPlus aria-hidden="true" />
						{strings.invite.open}
					</Button>
				)}
			</header>
			{canInvite && (
				<InviteDialog
					tableId={tableId}
					tableName={table?.name ?? ""}
					open={inviteOpen}
					onOpenChange={setInviteOpen}
				/>
			)}

			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto w-full max-w-[720px] px-4 py-4">
					{status === "error" ? (
						<div className="flex flex-col items-center gap-4 pt-12 text-center">
							<h2 className="text-xl font-semibold">
								{notFound ? strings.table.notFoundTitle : strings.table.openErrorTitle}
							</h2>
							<p className="text-muted-foreground">
								{notFound ? strings.table.notFoundBody : strings.table.openErrorBody}
							</p>
							{!notFound && (
								<Button onClick={() => void dispatch(openTable(tableId))}>
									{strings.table.retry}
								</Button>
							)}
						</div>
					) : status === "loading" && events.length === 0 ? (
						<div className="flex flex-col gap-4">
							<Skeleton className="h-24 w-full" />
							<Skeleton className="h-14 w-full" />
							<Skeleton className="h-14 w-full" />
						</div>
					) : (
						<div
							role="log"
							aria-live="polite"
							aria-label={strings.table.feedLabel}
							className="flex flex-col gap-4"
						>
							{events.map((event) => (
								<FeedItem key={event.seq} event={event} seats={seats} />
							))}
						</div>
					)}
				</div>
			</main>
		</div>
	);
}
