import { newClientCmdId } from "@rpg/core";
import { Check, Hand, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { postMessage } from "@/services/api";
import { nextSessionAsked, type ChapterClosing, type SendState } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { eventsReceived, reportRefusal } from "@/store/tableSlice";
import { strings } from "@/strings";

const s = strings.chapters;
const fillRandom = (bytes: Uint8Array<ArrayBuffer>) => crypto.getRandomValues(bytes);

/**
 * "Pedir a próxima sessão" (Phase 2 UI-SPEC): a player's click sends one fixed sentence to the
 * Conversa, for everybody. It is a message in the person's name, so only a click ever sends it,
 * and a failure waits for another click (same clientCmdId: never two messages). "Pedido enviado"
 * lasts for this closing of the session, on this device, while the app is open. Give it a `key`
 * per closing, so a new one starts with its own id.
 */
export function AskNextSession({
	tableId,
	number,
	closedAt,
}: ChapterClosing & { tableId: string }) {
	const dispatch = useAppDispatch();
	const asked = useAppSelector((state) => {
		const last = state.composer.askedNext[tableId];
		return last?.number === number && last.closedAt === closedAt;
	});
	const [sendState, setSendState] = useState<SendState>("idle");
	const clientCmdId = useRef(newClientCmdId(fillRandom));

	async function ask() {
		if (asked || sendState === "sending") return;
		setSendState("sending");
		try {
			const { event } = await postMessage(tableId, {
				channel: "conversation",
				blocks: [{ type: "ooc", text: s.askNextMessage }],
				to: [],
				replyTo: null,
				clientCmdId: clientCmdId.current,
			});
			dispatch(eventsReceived({ tableId, events: [event] }));
			dispatch(nextSessionAsked({ tableId, number, closedAt }));
			setSendState("idle");
		} catch (error) {
			setSendState("failed");
			dispatch(reportRefusal(tableId, error));
		}
	}

	const sending = sendState === "sending";
	const Icon = asked ? Check : sending ? Loader2 : Hand;
	return (
		<div className="flex flex-col items-start gap-2">
			<Button variant="outline" disabled={asked || sending} onClick={() => void ask()}>
				<Icon className={sending && !asked ? "animate-spin" : undefined} aria-hidden="true" />
				{asked ? s.askNextSent : sending ? s.askNextSending : s.askNext}
			</Button>
			{sendState === "failed" && !asked && (
				<p role="alert" className="text-sm text-destructive">
					{s.askNextError}
				</p>
			)}
		</div>
	);
}
