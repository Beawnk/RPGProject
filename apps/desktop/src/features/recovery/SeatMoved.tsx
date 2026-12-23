import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { strings } from "@/strings";

const s = strings.table;

/**
 * Phase 2 D-22: what the old device shows in place of the feed once its seat went to another one.
 * It is not a lost connection and there is nothing to try again. The text is announced, because
 * it may take the place of what the person was reading or writing.
 */
export function SeatMoved({ tableName }: { tableName: string | undefined }) {
	return (
		<div className="min-h-0 flex-1 overflow-y-auto">
			<div className="mx-auto flex w-full max-w-[720px] flex-col items-center gap-4 px-4 pt-12 text-center">
				<div role="alert" className="flex flex-col gap-4">
					<h2 className="text-xl font-semibold">{s.seatMovedTitle}</h2>
					<p className="text-muted-foreground wrap-anywhere">
						{s.seatMovedBefore}
						{tableName && (
							<>
								{" "}
								<bdi>{tableName}</bdi>
							</>
						)}
						{s.seatMovedAfter}
					</p>
				</div>
				<Button asChild variant="outline">
					<Link to="/mesas">{s.backToTablesLong}</Link>
				</Button>
			</div>
		</div>
	);
}
