import { newClientCmdId } from "@rpg/core";
import { Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { postMessage } from "@/services/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { eventsReceived } from "@/store/tableSlice";
import { strings } from "@/strings";

const fillRandom = (bytes: Uint8Array<ArrayBuffer>) => crypto.getRandomValues(bytes);

/** The composer at the bottom of the table (GM narration; plan 01-06 Task 2 completes it). */
export function Composer({ tableId }: { tableId: string }) {
	const dispatch = useAppDispatch();
	const connected = useAppSelector((state) => state.connection.status === "open");
	const [text, setText] = useState("");
	const [sending, setSending] = useState(false);

	async function send() {
		if (sending || !connected || text.trim() === "") return;
		setSending(true);
		try {
			const { event } = await postMessage(tableId, {
				type: "narration",
				text,
				clientCmdId: newClientCmdId(fillRandom),
			});
			dispatch(eventsReceived([event]));
			setText("");
		} catch {
			// The text stays in the box (Task 2 adds the error line and "Tentar de novo").
		} finally {
			setSending(false);
		}
	}

	return (
		<form
			className="flex items-end gap-2"
			onSubmit={(event) => {
				event.preventDefault();
				void send();
			}}
		>
			<Textarea
				value={text}
				onChange={(event) => setText(event.target.value)}
				placeholder={strings.composer.gmPlaceholder}
				aria-label={strings.composer.gmPlaceholder}
			/>
			<Button
				type="submit"
				aria-label={strings.composer.sendLabel}
				disabled={!connected || sending}
			>
				<Send aria-hidden="true" />
				{strings.composer.send}
			</Button>
		</form>
	);
}
