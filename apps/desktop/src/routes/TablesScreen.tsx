import { ChevronRight, KeyRound, Pencil, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { NameDialog } from "@/features/identity/NameDialog";
import { AppMenu } from "@/features/menu/AppMenu";
import { CreateTableDialog } from "@/features/tables/CreateTableDialog";
import { orderMyTables } from "@/lib/orderTables";
import { sameTableId } from "@/lib/sameTableId";
import { getLastOpenedMap } from "@/services/prefs";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { loadIdentity } from "@/store/identitySlice";
import { loadMyTables } from "@/store/tablesSlice";
import { strings } from "@/strings";
import { WelcomeScreen } from "./WelcomeScreen";

const s = strings.tables;

type Notice = { notice: "lastTableGone" } | { notice: "seatMoved"; tableId: string };

/** Navigation state TableScreen sets when the last table could not be reopened (D-13, Phase 2 D-22). */
function noticeOf(state: unknown): Notice | null {
	if (typeof state !== "object" || state === null || !("notice" in state)) return null;
	if (state.notice === "lastTableGone") return { notice: "lastTableGone" };
	if (state.notice !== "seatMoved" || !("tableId" in state)) return null;
	return typeof state.tableId === "string" ? { notice: "seatMoved", tableId: state.tableId } : null;
}

/**
 * Phase 2 D-22: the seat this device had went to another one. The name comes with the list, so
 * the notice waits for it, and goes without the name when the list failed. It is over once the
 * device has a seat at that table again.
 */
function SeatMovedNotice({ tableId }: { tableId: string }) {
	const { items, moved, status } = useAppSelector((state) => state.tables);
	const isThisTable = (table: { tableId: string }) => sameTableId(table.tableId, tableId);
	const tableName = moved.find(isThisTable)?.tableName;
	const loading = status === "idle" || status === "loading";
	if (items.some(isThisTable) || (loading && tableName === undefined)) return null;
	return (
		<p role="status" className="text-sm text-muted-foreground wrap-anywhere max-sky:pr-20">
			{s.seatMovedBefore}
			{tableName && (
				<>
					{" "}
					<bdi>{tableName}</bdi>
				</>
			)}
			{s.seatMovedAfter}
		</p>
	);
}

/**
 * S4 Minhas mesas (D-06): every table of this device, the last opened first. Reloads the list
 * on every visit (a table joined on another screen shows up). Without tables it is S1.
 */
export function TablesScreen() {
	const dispatch = useAppDispatch();
	const location = useLocation();
	const identity = useAppSelector((state) => state.identity);
	const { items, status } = useAppSelector((state) => state.tables);
	const notice = noticeOf(location.state);
	const anonymous = identity.checked && identity.status === "anonymous";
	const [nameOpen, setNameOpen] = useState(false);
	const [createOpen, setCreateOpen] = useState(false);

	useEffect(() => {
		void dispatch(loadIdentity());
	}, [dispatch]);

	useEffect(() => {
		if (!anonymous) void dispatch(loadMyTables());
	}, [dispatch, anonymous]);

	const ordered = useMemo(() => orderMyTables(items, getLastOpenedMap()), [items]);

	if (anonymous || (status === "ready" && items.length === 0)) return <WelcomeScreen />;

	return (
		<div className="flex min-h-svh flex-col">
			{/* Transparent over the sky; `data-app-header` tells the sky that the screen has a header. */}
			<header
				data-app-header
				className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-transparent px-4"
			>
				<p className="truncate text-sm font-semibold tracking-(--tracking-title) text-muted-foreground">
					{strings.app.name}
				</p>
				{/* One group, so the ⋯ stays in the corner while the name is not known. */}
				<div className="flex min-w-0 items-center gap-2">
					{identity.displayName && (
						<Button
							variant="ghost"
							// `shrink`: a button never does by itself, and a long name would push the ⋯ out.
							className="min-w-0 shrink font-normal"
							onClick={() => setNameOpen(true)}
						>
							<Pencil aria-hidden="true" />
							<span className="truncate">
								{strings.identity.youBefore}
								<strong className="font-semibold">{identity.displayName}</strong>
							</span>
						</Button>
					)}
					<AppMenu />
				</div>
			</header>
			<NameDialog open={nameOpen} onOpenChange={setNameOpen} />
			<CreateTableDialog open={createOpen} onOpenChange={setCreateOpen} />
			<main className="mx-auto flex w-full max-w-[640px] flex-col gap-8 px-4 pt-8 pb-12">
				{notice?.notice === "seatMoved" && <SeatMovedNotice tableId={notice.tableId} />}
				{notice?.notice === "lastTableGone" && (
					<p role="status" className="text-sm text-muted-foreground max-sky:pr-20">
						{s.lastTableGone}
					</p>
				)}
				<div className="flex flex-col gap-4">
					<h1 className="text-2xl font-semibold tracking-(--tracking-display)">{s.title}</h1>
					<div className="flex flex-wrap gap-2">
						<Button asChild variant="outline">
							<Link to="/entrar">
								<KeyRound aria-hidden="true" />
								{s.join}
							</Link>
						</Button>
						<Button variant="outline" onClick={() => setCreateOpen(true)}>
							<Plus aria-hidden="true" />
							{s.create}
						</Button>
					</div>
				</div>
				{status === "idle" || status === "loading" ? (
					<div className="flex flex-col gap-2">
						<Skeleton className="h-16 w-full rounded-xl" />
						<Skeleton className="h-16 w-full rounded-xl" />
						<Skeleton className="h-16 w-full rounded-xl" />
					</div>
				) : status === "error" ? (
					<div className="flex flex-col items-start gap-2">
						<p className="text-sm text-destructive">{s.loadError}</p>
						<Button variant="outline" onClick={() => void dispatch(loadMyTables())}>
							{s.retry}
						</Button>
					</div>
				) : (
					ordered.length > 0 && (
						<ul className="flex flex-col gap-2">
							{ordered.map((table) => (
								<li key={table.tableId}>
									<Link
										to={`/mesa/${table.tableId}`}
										className="flex min-h-16 items-center gap-4 rounded-xl border border-frame bg-card p-4 text-card-foreground inset-ring-2 inset-ring-frame transition-colors hover:bg-accent"
									>
										<span className="line-clamp-2 min-w-0 flex-1 text-base font-semibold break-words">
											{table.tableName}
										</span>
										<Badge variant="secondary">
											{table.role === "gm" ? s.roleGm : s.rolePlayer}
										</Badge>
										<ChevronRight
											className="size-4 shrink-0 text-muted-foreground"
											aria-hidden="true"
										/>
									</Link>
								</li>
							))}
						</ul>
					)
				)}
			</main>
		</div>
	);
}
