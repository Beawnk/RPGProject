import { can } from "@rpg/core";
import { ArrowLeft, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Composer } from "@/features/composer/Composer";
import { FeedList } from "@/features/feed/FeedList";
import { InviteDialog } from "@/features/invite/InviteDialog";
import { ParticipantsPanel } from "@/features/participants/ParticipantsPanel";
import { clearLastTableId } from "@/services/prefs";
import { connectTable } from "@/services/socket";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { openTable } from "@/store/tableSlice";
import { strings } from "@/strings";
import { openErrorKind } from "./openErrorKind";

/** Navigation state StartGate sets when it reopens the last table on its own (D-13). */
function cameFromStart(state: unknown): boolean {
	return (
		typeof state === "object" && state !== null && "fromStart" in state && state.fromStart === true
	);
}

/**
 * S5 Mesa: header with the table name, the feed column (FeedList) and the composer.
 * A failed open shows "Não foi possível abrir a mesa" (retry) or "Mesa não encontrada", both
 * with the way back; a table gone while reopening it from the start sends the person to S4.
 */
export function TableScreen() {
	const { tableId = "" } = useParams();
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const location = useLocation();
	const fromStart = cameFromStart(location.state);
	const { table, seats, events, status, loadError, mySeatId } = useAppSelector(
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

	const errorKind = status === "error" && loadError ? openErrorKind(loadError) : null;
	const notFound = errorKind === "notFound";
	const leaveForList = notFound && fromStart;

	// D-13: the last table is gone, so the start never tries it again; S4 explains it.
	useEffect(() => {
		if (!leaveForList) return;
		clearLastTableId();
		navigate("/mesas", { replace: true, state: { notice: "lastTableGone" } });
	}, [leaveForList, navigate]);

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

			<div className="flex min-h-0 flex-1">
				<div className="flex min-w-0 flex-1 flex-col">
					<main className="flex min-h-0 flex-1 flex-col">
						{leaveForList ? null : errorKind ? (
							<div className="min-h-0 flex-1 overflow-y-auto">
								<div className="mx-auto flex w-full max-w-[720px] flex-col items-center gap-4 px-4 pt-12 text-center">
									<h2 className="text-xl font-semibold">
										{notFound ? strings.table.notFoundTitle : strings.table.openErrorTitle}
									</h2>
									<p className="text-muted-foreground">
										{notFound ? strings.table.notFoundBody : strings.table.openErrorBody}
									</p>
									<div className="flex flex-wrap justify-center gap-2">
										{!notFound && (
											<Button onClick={() => void dispatch(openTable(tableId))}>
												{strings.table.retry}
											</Button>
										)}
										<Button asChild variant="outline">
											<Link to="/mesas">{strings.table.backToTablesLong}</Link>
										</Button>
									</div>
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

				{/* D-14/D-15: >= 1024px, a fixed 280px sidebar that scrolls on its own when short. */}
				{!errorKind && !leaveForList && (
					<aside className="hidden w-[280px] shrink-0 overflow-y-auto border-l border-sidebar-border bg-sidebar p-4 text-sidebar-foreground lg:block">
						<ParticipantsPanel />
					</aside>
				)}
			</div>
		</div>
	);
}
