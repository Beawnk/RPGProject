import { MAX_MESSAGE_CHARS, messageCounter, newClientCmdId, type MessageType } from "@rpg/core";
import { Footprints, Loader2, MessageCircle, ScrollText, Send } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatNumber } from "@/lib/format";
import { useConnectionView } from "@/features/connection/useConnectionView";
import { postMessage } from "@/services/api";
import { STORY_COMPOSER_ID } from "./ids";
import { modeChosen, type PlayerMode } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { eventsReceived } from "@/store/tableSlice";
import { strings } from "@/strings";

const s = strings.composer;
const fillRandom = (bytes: Uint8Array<ArrayBuffer>) => crypto.getRandomValues(bytes);

const PLAYER_COPY: Record<PlayerMode, { helper: string; placeholder: string }> = {
	action: { helper: s.actionHelper, placeholder: s.actionPlaceholder },
	speech: { helper: s.speechHelper, placeholder: s.speechPlaceholder },
};

type SendState = "idle" | "sending" | "failed";

/**
 * The composer at the bottom of S5 (UI-SPEC "Compositor"). The GM narrates (D-09); a player
 * picks action or speech (D-08). The counter uses the same core count as the server (D-12),
 * and a failed send keeps the text and retries with the same clientCmdId (no duplicates).
 */
export function Composer({ tableId }: { tableId: string }) {
	const dispatch = useAppDispatch();
	const { status: connection, online } = useConnectionView();
	const myRole = useAppSelector((state) => {
		const { seats, mySeatId } = state.table;
		return seats.find((seat) => seat.id === mySeatId)?.role;
	});
	const isGm = myRole === "gm";
	const mode = useAppSelector((state) => state.composer.modeByTable[tableId] ?? "action");

	const [text, setText] = useState("");
	const [sendState, setSendState] = useState<SendState>("idle");
	/** Id of the text being sent: kept for "Tentar de novo", dropped once the text changes. */
	const pendingCmdId = useRef<string | null>(null);
	const box = useRef<HTMLTextAreaElement>(null);

	const type: MessageType = isGm ? "narration" : mode;
	// During RECONNECT_GRACE_MS of a drop the composer still counts as connected: sending is an
	// HTTP POST with an idempotent clientCmdId, so it lands or fails with the text kept. After the
	// grace "Enviar" turns off and the text stays (author, 2026-12-17).
	const connected = online;
	// UI-SPEC "Abrindo a mesa": until the socket first opens (or the seat is known) the box is
	// disabled and says "Conectando…". A drop later never disables it: the text stays.
	const opening = connection === "connecting" || myRole === undefined;
	const counter = messageCounter(text);
	const sending = sendState === "sending";
	const canSend = connected && !opening && counter.sendable && !sending;
	const placeholder = opening
		? s.connecting
		: isGm
			? s.gmPlaceholder
			: PLAYER_COPY[mode].placeholder;

	function startNewText() {
		pendingCmdId.current = null;
		if (sendState === "failed") setSendState("idle");
	}

	async function send() {
		if (!canSend) return;
		const clientCmdId = pendingCmdId.current ?? newClientCmdId(fillRandom);
		pendingCmdId.current = clientCmdId;
		setSendState("sending");
		try {
			const { event } = await postMessage(tableId, { type, text, clientCmdId });
			// CR-51: dropped by the slice if the person already left this table.
			dispatch(eventsReceived({ tableId, events: [event] }));
			pendingCmdId.current = null;
			setText("");
			setSendState("idle");
			box.current?.focus();
		} catch {
			setSendState("failed");
		}
	}

	function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
		if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
		event.preventDefault();
		void send();
	}

	const max = formatNumber(MAX_MESSAGE_CHARS);

	return (
		<form
			className="flex flex-col gap-2"
			onSubmit={(event) => {
				event.preventDefault();
				void send();
			}}
		>
			{myRole !== undefined && (
				<div className="flex flex-wrap items-center gap-2">
					{isGm ? (
						<p className="flex items-center gap-1 text-sm font-semibold text-feed-narration">
							<ScrollText className="size-4" aria-hidden="true" />
							{s.gmLabel}
						</p>
					) : (
						<ToggleGroup
							type="single"
							variant="outline"
							aria-label={s.typeLabel}
							value={mode}
							onValueChange={(value) => {
								if (value !== "action" && value !== "speech") return;
								startNewText();
								dispatch(modeChosen({ tableId, mode: value }));
							}}
						>
							<ToggleGroupItem
								value="action"
								className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
							>
								<Footprints aria-hidden="true" />
								{s.action}
							</ToggleGroupItem>
							<ToggleGroupItem
								value="speech"
								className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
							>
								<MessageCircle aria-hidden="true" />
								{s.speech}
							</ToggleGroupItem>
						</ToggleGroup>
					)}
					<p className="text-sm text-muted-foreground">
						{isGm ? s.gmHelper : PLAYER_COPY[mode].helper}
					</p>
				</div>
			)}

			<div className="flex items-end gap-2">
				<Textarea
					ref={box}
					id={STORY_COMPOSER_ID}
					rows={1}
					value={text}
					onChange={(event) => {
						setText(event.target.value);
						startNewText();
					}}
					onKeyDown={onKeyDown}
					placeholder={placeholder}
					aria-label={placeholder}
					aria-invalid={counter.over || undefined}
					readOnly={sending}
					disabled={opening}
					className="max-h-[calc(12*1.5rem+1rem+2px)] min-h-11 resize-none overflow-y-auto text-base leading-6 md:text-base"
				/>
				<Button type="submit" className="h-11" aria-label={s.sendLabel} disabled={!canSend}>
					{sending ? (
						<Loader2 className="animate-spin" aria-hidden="true" />
					) : (
						<Send aria-hidden="true" />
					)}
					{sending ? s.sending : s.send}
				</Button>
			</div>

			<div className="flex items-start justify-between gap-4 text-sm">
				<p className="text-muted-foreground">{connected ? s.keyHint : s.offlineHint}</p>
				{counter.visible && (
					<p
						className={cn(
							"shrink-0 text-right",
							counter.over ? "text-destructive" : "text-muted-foreground",
						)}
						aria-live={counter.live ? "polite" : undefined}
					>
						{counter.over
							? s.counterOver(formatNumber(counter.count), max, formatNumber(counter.excess))
							: s.counter(formatNumber(counter.count), max)}
					</p>
				)}
			</div>

			{sendState === "failed" && (
				<div className="flex flex-wrap items-center gap-2 text-sm">
					<p role="alert" className="text-destructive">
						{s.sendError}
					</p>
					<Button
						type="button"
						variant="link"
						className="h-auto p-0"
						disabled={!connected}
						onClick={() => void send()}
					>
						{s.retry}
					</Button>
				</div>
			)}
		</form>
	);
}
