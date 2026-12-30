import { channelOf, type CurrentEvent } from "@rpg/core";
import { Check, Copy, Pencil, Reply } from "lucide-react";
import {
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	type ComponentProps,
	type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useStartEdit } from "@/features/edit/editing";
import { useReply } from "@/features/reply/useReply";
import { copyText } from "@/lib/clipboard";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { copyTextOf } from "./copyText";
import type { MessageOption } from "./messageOptions";

const s = strings.feed;

/** How long "Copiado!" is read before the menu goes away. */
export const MENU_COPIED_MS = 1000;

/**
 * An item acts only with a press that began on it. The menu opens while a finger is still down, and
 * Radix would choose the item under it when it is released.
 */
function Item(props: ComponentProps<typeof DropdownMenuItem>) {
	const pressed = useRef(false);
	const forget = () => {
		pressed.current = false;
	};
	return (
		<DropdownMenuItem
			className="min-h-11 font-medium text-foreground"
			onPointerDown={() => {
				pressed.current = true;
			}}
			onPointerUp={(event) => {
				if (!pressed.current) event.preventDefault();
				forget();
			}}
			onPointerLeave={forget}
			onPointerCancel={forget}
			{...props}
		/>
	);
}

/**
 * The menu of a held message (Phase 2.1 D-12, UI-SPEC "Toque: menu ao segurar"). It shows the same
 * options as the header (messageOptions) and each does what its button does. What a choice does
 * waits for the menu to be gone, because an open menu keeps the focus inside it. It follows the
 * message as it changes, and closes when no option is left.
 */
export function MessageMenu({
	event,
	options,
	messageRef,
	onClosed,
}: {
	event: CurrentEvent;
	options: readonly MessageOption[];
	/** The held message: the focus goes back to it when nothing else takes it. */
	messageRef: RefObject<HTMLElement | null>;
	/** The menu is gone and what was chosen is done: take it away. */
	onClosed: () => void;
}) {
	const tableId = useAppSelector((state) => state.table.tableId);
	const reply = useReply(tableId ?? "", channelOf(event));
	const startEdit = useStartEdit(event);
	const [dismissed, setDismissed] = useState(false);
	// A new object for each press, so a second copy restarts the wait.
	const [copied, setCopied] = useState<{ ok: boolean } | null>(null);
	const chosen = useRef<"reply" | "edit" | null>(null);
	const anchorRef = useRef<HTMLSpanElement>(null);
	const open = !dismissed && options.length > 0;

	useLayoutEffect(() => {
		const anchor = anchorRef.current;
		const message = messageRef.current?.getBoundingClientRect();
		if (!anchor || !message) return;
		anchor.style.top = `${message.bottom}px`;
		anchor.style.left = `${message.left}px`;
	}, [messageRef]);

	useEffect(() => {
		if (!copied?.ok) return;
		const timer = setTimeout(() => setDismissed(true), MENU_COPIED_MS);
		return () => clearTimeout(timer);
	}, [copied]);

	function afterClose() {
		if (chosen.current === "reply") reply.start(event);
		else if (chosen.current === "edit") startEdit("menu");
		else messageRef.current?.focus({ preventScroll: true });
		onClosed();
	}

	const failed = copied?.ok === false;
	const CopyIcon = copied?.ok ? Check : Copy;
	return createPortal(
		<DropdownMenu open={open} onOpenChange={(next) => !next && setDismissed(true)}>
			<DropdownMenuTrigger asChild>
				<span ref={anchorRef} aria-hidden="true" className="pointer-events-none fixed size-0" />
			</DropdownMenuTrigger>
			<DropdownMenuContent
				// Its own name: Radix would take it from the anchor.
				aria-labelledby={undefined}
				aria-label={s.messageOptions}
				align="start"
				sideOffset={0}
				className="w-50"
				onCloseAutoFocus={(autoFocus) => {
					autoFocus.preventDefault();
					afterClose();
				}}
			>
				{options.map((option) =>
					option === "reply" ? (
						<Item
							key={option}
							// Nothing about the answer changes while a message is on its way (useReply).
							disabled={reply.sending}
							onSelect={() => {
								chosen.current = "reply";
								setDismissed(true);
							}}
						>
							<Reply aria-hidden="true" />
							{strings.reply.buttonTooltip}
						</Item>
					) : option === "copy" ? (
						<Item
							key={option}
							variant={failed ? "destructive" : "default"}
							className={failed ? "min-h-11 font-medium" : "min-h-11 font-medium text-foreground"}
							onSelect={(select) => {
								select.preventDefault();
								void copyText(copyTextOf(event.blocks)).then((ok) => setCopied({ ok }));
							}}
						>
							<CopyIcon aria-hidden="true" />
							{copied?.ok ? strings.invite.copied : failed ? s.copyTextFailed : s.copyText}
						</Item>
					) : (
						<Item
							key={option}
							onSelect={() => {
								chosen.current = "edit";
								setDismissed(true);
							}}
						>
							<Pencil aria-hidden="true" />
							{strings.edit.button}
						</Item>
					),
				)}
				{/* Inside the menu: what is outside it is hidden from a screen reader while it is open. */}
				<span role="alert" className="sr-only">
					{failed ? s.copyTextFailedAlert : ""}
				</span>
				<span aria-live="polite" className="sr-only">
					{copied?.ok ? strings.invite.copied : ""}
				</span>
			</DropdownMenuContent>
		</DropdownMenu>,
		document.body,
	);
}
