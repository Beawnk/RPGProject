import { can } from "@rpg/core";
import { ArrowLeft, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Composer } from "@/features/composer/Composer";
import { FeedList } from "@/features/feed/FeedList";
import { InviteDialog } from "@/features/invite/InviteDialog";
import { connectTable } from "@/services/socket";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { openTable } from "@/store/tableSlice";
import { strings } from "@/strings";

/** S5 Mesa: header with the table name, the feed column (FeedList) and the composer. */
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

	// FEED-07: live connection while the table is on screen (reloads the snapshot on every open).
	useEffect(() => connectTable(tableId), [tableId]);

	const notFound = errorCode === "not_member" || errorCode === "table_not_found";

	return (
		<div className="flex h-svh flex-col">
			<header className="flex h-14 shrink-0 items-center gap-2 border-b bg-card px-4">
				{/* D-13: the way back to the list, always visible. */}
				<Button asChild variant="ghost">
					<Link to="/mesas">
						<ArrowLeft aria-hidden="true" />
						{strings.table.backToTables}
					</Link>
				</Button>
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

			<main className="flex min-h-0 flex-1 flex-col">
				{status === "error" ? (
					<div className="min-h-0 flex-1 overflow-y-auto">
						<div className="mx-auto flex w-full max-w-[720px] flex-col items-center gap-4 px-4 pt-12 text-center">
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
					</div>
				) : status === "loading" && events.length === 0 ? (
					<div className="mx-auto flex w-full max-w-[720px] flex-col gap-4 px-4 py-4">
						<Skeleton className="h-24 w-full" />
						<Skeleton className="h-14 w-full" />
						<Skeleton className="h-14 w-full" />
					</div>
				) : (
					<FeedList key={tableId} />
				)}
			</main>

			{mySeat && (
				<footer className="shrink-0 border-t bg-card p-4">
					<div className="mx-auto w-full max-w-[720px]">
						<Composer tableId={tableId} />
					</div>
				</footer>
			)}
		</div>
	);
}
