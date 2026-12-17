import { formatInviteCode, type InviteState } from "@rpg/core";
import { Ban, Clock, Loader2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDayMonth, formatTime } from "@/lib/format";
import { createInvite, getInvite, revokeInvite } from "@/services/api";
import { strings } from "@/strings";
import { ConfirmInviteAction } from "./ConfirmInviteAction";
import { inviteLink } from "./link";

const s = strings.invite;

interface InviteDialogProps {
	tableId: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

/**
 * D1 Convidar (UI-SPEC), first slice: generate the table's code and show code, link and validity.
 * Plan 01-05 adds copy buttons, "Gerar código novo", "Revogar convite" and the seat count.
 */
export function InviteDialog({ tableId, open, onOpenChange }: InviteDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-[480px] p-6 sm:max-w-[480px]">
				{/* Radix mounts the content only while open, so each opening reads the invite again. */}
				<InviteDialogBody tableId={tableId} />
			</DialogContent>
		</Dialog>
	);
}

function InviteDialogBody({ tableId }: { tableId: string }) {
	const linkId = useId();
	const [state, setState] = useState<InviteState | null>(null);
	const [loading, setLoading] = useState(true);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let active = true;
		getInvite(tableId)
			.then((loaded) => {
				if (active) setState(loaded);
			})
			.catch(() => {
				if (active) setError(s.updateError);
			})
			.finally(() => {
				if (active) setLoading(false);
			});
		return () => {
			active = false;
		};
	}, [tableId]);

	async function handleGenerate() {
		if (pending) return;
		setPending(true);
		setError(null);
		try {
			const invite = await createInvite(tableId);
			setState((previous) => ({
				invite,
				lastExpiredAt: null,
				playerCount: previous?.playerCount ?? 0,
			}));
		} catch {
			setError(s.updateError);
		} finally {
			setPending(false);
		}
	}

	/** D-18: on failure the previous invite stays on screen with the error above the footer. */
	async function handleRevoke() {
		if (pending) return;
		setPending(true);
		setError(null);
		try {
			await revokeInvite(tableId);
			setState((previous) => ({
				invite: null,
				lastExpiredAt: null,
				playerCount: previous?.playerCount ?? 0,
			}));
		} catch {
			setError(s.updateError);
		} finally {
			setPending(false);
		}
	}

	const invite = state?.invite ?? null;

	return (
		<>
			<DialogHeader>
				<DialogTitle className="text-xl font-semibold">{s.title}</DialogTitle>
				{!invite && !loading && <DialogDescription>{s.intro}</DialogDescription>}
			</DialogHeader>

			{loading ? (
				<Skeleton className="h-24 w-full" />
			) : invite ? (
				<div className="flex flex-col gap-4">
					<div className="flex flex-col gap-2">
						<p className="text-sm font-semibold">{s.codeLabel}</p>
						<p className="rounded-lg bg-secondary p-4 text-center font-mono text-2xl font-semibold tracking-widest">
							{formatInviteCode(invite.code)}
						</p>
					</div>
					<div className="flex flex-col gap-2">
						<Label htmlFor={linkId}>{s.linkLabel}</Label>
						<Input
							id={linkId}
							readOnly
							className="h-11"
							value={inviteLink(invite.code)}
							onFocus={(e) => e.currentTarget.select()}
						/>
					</div>
					<p className="flex items-center gap-1 text-sm text-muted-foreground">
						<Clock className="size-4" aria-hidden="true" />
						{s.validUntil(formatDayMonth(invite.expiresAt), formatTime(invite.expiresAt))}
					</p>
				</div>
			) : (
				<Button className="h-11 w-full" disabled={pending} onClick={() => void handleGenerate()}>
					{pending ? (
						<>
							<Loader2 className="animate-spin" aria-hidden="true" />
							{s.generating}
						</>
					) : (
						s.generate
					)}
				</Button>
			)}

			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}

			{invite && !loading && (
				<>
					<Separator />
					<div className="flex flex-wrap items-center justify-end gap-2">
						<ConfirmInviteAction
							title={s.revokeConfirmTitle}
							body={s.revokeConfirmBody(formatInviteCode(invite.code))}
							cancelLabel={s.keepInvite}
							confirmLabel={s.revoke}
							variant="destructive"
							onConfirm={() => void handleRevoke()}
						>
							<Button
								variant="ghost"
								className="h-11 text-destructive hover:text-destructive"
								disabled={pending}
							>
								<Ban aria-hidden="true" />
								{s.revoke}
							</Button>
						</ConfirmInviteAction>
					</div>
				</>
			)}
		</>
	);
}
