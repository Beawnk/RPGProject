import type { Channel, Version } from "@rpg/core";
import { cn } from "cn";
import { RefreshCw, X } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatFullDateTime } from "@/lib/format";
import { getVersions } from "@/services/api";
import { strings } from "@/strings";
import { editedMarkId } from "./editing";

const s = strings.versions;

interface VersionsProps {
	tableId: string;
	/** The message, not one of its edits. */
	seq: number;
	/** The text has the size it has in the list of this channel. */
	channel: Channel;
	/** The newest edit this client knows: another one means there is something new to read. */
	latestEditSeq: number;
}

/**
 * D6 Versões da mensagem (FEED-05, Phase 2 D-10): what the message said before each edit, for
 * everybody who received it. The server decides who that is; this only draws its answer. No
 * visible title and no footer: one sentence, one X, and the texts.
 */
export function VersionsDialog({
	open,
	onOpenChange,
	...versions
}: VersionsProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
	const areaRef = useRef<HTMLDivElement>(null);
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				showCloseButton={false}
				className="p-4 sm:max-w-[560px]"
				// The texts, so the arrows scroll them at once. On the X its Tooltip would open by itself,
				// and the first Esc would close only the Tooltip.
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					areaRef.current?.focus();
				}}
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					document.getElementById(editedMarkId(versions.seq))?.focus();
				}}
			>
				<DialogTitle className="sr-only">{s.title}</DialogTitle>
				<div className="flex items-start justify-between gap-2">
					<DialogDescription>{s.audience}</DialogDescription>
					<TooltipProvider>
						<Tooltip>
							<TooltipTrigger asChild>
								<DialogClose asChild>
									{/* 44px to click, in a line as tall as its text. */}
									<Button
										type="button"
										variant="ghost"
										aria-label={s.close}
										className="-my-3 -mr-3 size-11 shrink-0 text-muted-foreground hover:text-foreground"
									>
										<X aria-hidden="true" />
									</Button>
								</DialogClose>
							</TooltipTrigger>
							<TooltipContent>{s.close}</TooltipContent>
						</Tooltip>
					</TooltipProvider>
				</div>
				<div
					ref={areaRef}
					role="region"
					aria-label={s.title}
					tabIndex={0}
					className="relative max-h-[70vh] min-w-0 overflow-y-auto"
				>
					{/* Radix mounts it only while open, so each opening reads the versions again. */}
					<VersionList {...versions} />
				</div>
			</DialogContent>
		</Dialog>
	);
}

/** "Versão atual", "Versão de" or "Original", by its place in the list (newest first). */
function versionLabel(index: number, count: number, createdAt: number): string {
	const when = formatFullDateTime(createdAt);
	if (index === count - 1) return s.original(when);
	return index === 0 ? s.current(when) : s.earlier(when);
}

/**
 * The versions, newest first. An edit that arrives live (`latestEditSeq`) reads them again and
 * what is on screen stays until the answer, also when that read fails.
 */
function VersionList({ tableId, seq, channel, latestEditSeq }: VersionsProps) {
	const [versions, setVersions] = useState<Version[] | null>(null);
	const [failed, setFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);

	useEffect(() => {
		let active = true;
		getVersions(tableId, seq)
			.then((loaded) => {
				if (!active) return;
				setVersions([...loaded.versions].reverse());
				setFailed(false);
			})
			.catch(() => {
				if (active) setFailed(true);
			});
		return () => {
			active = false;
		};
	}, [tableId, seq, latestEditSeq, attempt]);

	function retry() {
		setFailed(false);
		setAttempt((current) => current + 1);
	}

	return (
		<div className="flex flex-col gap-4">
			{failed ? (
				<div className="flex flex-col items-start gap-3">
					<p role="alert" className="text-sm text-destructive">
						{s.loadError}
					</p>
					<Button type="button" variant="outline" className="h-11" onClick={retry}>
						<RefreshCw aria-hidden="true" />
						{s.retry}
					</Button>
				</div>
			) : (
				versions === null && (
					<div className="flex flex-col gap-2" data-testid="versions-skeleton">
						<span className="sr-only">{s.loading}</span>
						<Skeleton className="h-4 w-full" />
						<Skeleton className="h-4 w-full" />
						<Skeleton className="h-4 w-2/3" />
					</div>
				)
			)}
			{versions?.map((version, index) => (
				<Fragment key={version.seq}>
					{index > 0 && <Separator />}
					<article className="flex flex-col gap-1">
						<h3 className="text-sm font-semibold">
							{versionLabel(index, versions.length, version.createdAt)}
						</h3>
						{/* A text node, never HTML, like the message itself (D-10). */}
						<p
							className={cn(
								"whitespace-pre-wrap wrap-anywhere",
								channel === "story" ? "text-base" : "text-sm",
							)}
						>
							{version.text}
						</p>
					</article>
				</Fragment>
			))}
		</div>
	);
}
