import { can } from "@rpg/core";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { ParticipantRow } from "./ParticipantRow";
import { countOnline, groupSeats } from "./order";

const s = strings.participants;
const SECTION = "text-sm font-semibold tracking-(--tracking-title) text-muted-foreground";

/** Three 32px row skeletons while the table opens (UI-SPEC "Participantes ao abrir a mesa"). */
function RowSkeletons() {
	return (
		<div className="flex flex-col" data-testid="participants-skeleton">
			{[0, 1, 2].map((key) => (
				<div key={key} className="flex h-11 items-center gap-2">
					<Skeleton className="size-8 rounded-md" />
					<Skeleton className="h-4 flex-1" />
				</div>
			))}
		</div>
	);
}

/**
 * D-14/D-15: who sits at the table and who has it open right now, Discord style: the GM, then
 * the players in the order they arrived, which also gives the avatar colors; being offline moves
 * nobody (groupSeats). Second tab of the table's column (TableColumn).
 */
export function ParticipantsPanel() {
	const { tableId, seats, online, mySeatId, status } = useAppSelector((state) => state.table);
	const loading = seats.length === 0 && status !== "ready";
	const { gm, players } = groupSeats(seats, online, mySeatId);
	const iAmGm = gm?.isMe === true;
	const mySeat = seats.find((seat) => seat.id === mySeatId);
	const recoverAt = mySeat !== undefined && can(mySeat, "seat:recover") ? tableId : null;

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-col gap-1">
				<h2 className="text-sm font-semibold tracking-(--tracking-title) text-foreground">
					{s.title}
				</h2>
				{!loading && (
					<p className="text-sm text-muted-foreground">
						{s.summary(countOnline(seats, online), players.length + (gm ? 1 : 0))}
					</p>
				)}
			</div>

			{loading ? (
				<RowSkeletons />
			) : (
				<>
					<section className="flex flex-col gap-1">
						<h3 className={SECTION}>{s.gmSection}</h3>
						<ul className="flex flex-col">{gm && <ParticipantRow participant={gm} />}</ul>
					</section>
					<section className="flex flex-col gap-1">
						<h3 className={SECTION}>{s.playersSection(players.length)}</h3>
						{players.length > 0 ? (
							<ul className="flex flex-col">
								{players.map((player) => (
									<ParticipantRow key={player.id} participant={player} recoverAt={recoverAt} />
								))}
							</ul>
						) : (
							<div className="flex flex-col gap-1 text-sm text-muted-foreground">
								<p>{s.noPlayers}</p>
								{iAmGm && <p>{s.noPlayersGmHint}</p>}
							</div>
						)}
					</section>
				</>
			)}
		</div>
	);
}
