import { channelOf, type CurrentEvent } from "@rpg/core";
import { Check, Copy, Pencil, Reply } from "lucide-react";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	type ComponentProps,
	type ReactNode,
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
import { menuPlace } from "./menuPlace";
import { PreviewContext } from "./messagePreview";
import type { MessageOption } from "./messageOptions";

const s = strings.feed;

/** How long "Copiado!" is read before the menu goes away. */
export const MENU_COPIED_MS = 1000;
/** The w-50 of the menu, for before it has a size. */
const MENU_WIDTH = 200;
/** In and out in 150ms, by opacity alone. index.css zeroes it with reduced motion. */
const FADE =
	"animate-in fade-in-0 duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:fill-mode-forwards";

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
 * The menu of a held message (Phase 2.1 D-12, UI-SPEC "Toque: menu ao segurar"): the whole window
 * darkens and blurs, a copy of the message stays sharp where it was, and the menu goes beside it
 * (menuPlace). The copy is needed because the original is inside the scroll of the list and, in
 * the Conversa, inside the Sheet. The menu shows the same options as the header (messageOptions)
 * and each does what its button does. What a choice does waits for the menu to be gone, because an
 * open menu keeps the focus inside it. It follows the message as it changes, and closes when no
 * option is left. While it is open the list behind does not scroll (the modal menu).
 */
export function MessageMenu({
	event,
	options,
	messageRef,
	preview,
	onClosed,
}: {
	event: CurrentEvent;
	options: readonly MessageOption[];
	/** The held message: the focus goes back to it when nothing else takes it. */
	messageRef: RefObject<HTMLElement | null>;
	/** The message drawn again, for the copy. */
	preview: ReactNode;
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
	const copyRef = useRef<HTMLDivElement>(null);
	const menuRef = useRef<HTMLDivElement>(null);
	/** Where the message was when held: what arrives meanwhile does not move the copy. */
	const origin = useRef<DOMRect>(null);
	const pressedBackground = useRef(false);
	const open = !dismissed && options.length > 0;

	/** Written on the elements, as the app has no style in its JSX. */
	const place = useCallback(() => {
		const anchor = anchorRef.current;
		const copy = copyRef.current;
		const menu = menuRef.current;
		origin.current ??= messageRef.current?.getBoundingClientRect() ?? null;
		const from = origin.current;
		if (!anchor || !copy || !from) return;
		copy.style.width = `${from.width}px`;
		const height = copy.scrollHeight || from.height;
		const at = menuPlace({
			message: { top: from.top, left: from.left, width: from.width, height },
			// Its whole size, not the one Radix may have cut to the room under the last place.
			menu: {
				width: menu?.offsetWidth || MENU_WIDTH,
				height: menu ? menu.scrollHeight + menu.offsetHeight - menu.clientHeight : 0,
			},
			viewport: { width: window.innerWidth, height: window.innerHeight },
		});
		copy.style.top = `${at.message.top}px`;
		copy.style.left = `${at.message.left}px`;
		copy.style.width = `${at.message.width}px`;
		copy.style.maxHeight = `${at.message.height}px`;
		// Clipped only when cut: the glow of a narration goes outside its box.
		copy.style.overflow = at.message.height < height ? "hidden" : "";
		anchor.style.top = `${at.menu.top}px`;
		anchor.style.left = `${at.menu.left}px`;
	}, [messageRef]);

	// On every render: the message or an item may have changed size.
	useLayoutEffect(place);
	useEffect(() => {
		window.addEventListener("resize", place);
		return () => window.removeEventListener("resize", place);
	}, [place]);
	/** Radix draws the menu a commit after this one, so it is placed again once it has a size. */
	const measureMenu = useCallback(
		(menu: HTMLDivElement | null) => {
			menuRef.current = menu;
			if (menu) place();
		},
		[place],
	);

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
	const state = open ? "open" : "closed";
	// Background, copy and menu, in this order in the body, all on the same level.
	return createPortal(
		<DropdownMenu open={open} onOpenChange={(next) => !next && setDismissed(true)}>
			{/* It takes the whole press, so nothing under it is ever pressed. */}
			<div
				data-slot="message-backdrop"
				data-state={state}
				className={`pointer-events-auto fixed inset-0 z-50 bg-black/60 backdrop-blur-xs ${FADE}`}
				onPointerDown={() => {
					pressedBackground.current = true;
				}}
				onClick={() => {
					if (pressedBackground.current) setDismissed(true);
				}}
			/>
			{/* A message with no background of its own gets one here, outward, moving no text. */}
			<div
				ref={copyRef}
				data-slot="message-copy"
				data-state={state}
				aria-hidden="true"
				inert
				// The ring is the padding outward: its 8px add to the corner, which ends up rounded-lg.
				className={`pointer-events-none fixed z-50 rounded-lg not-has-[>.bg-card]:rounded-[calc(var(--radius-card)-8px)] not-has-[>.bg-card]:bg-background not-has-[>.bg-card]:ring-8 not-has-[>.bg-card]:ring-background ${FADE}`}
			>
				<PreviewContext value={true}>{preview}</PreviewContext>
			</div>
			<DropdownMenuTrigger asChild>
				<span ref={anchorRef} aria-hidden="true" className="pointer-events-none fixed size-0" />
			</DropdownMenuTrigger>
			<DropdownMenuContent
				ref={measureMenu}
				avoidCollisions={false}
				updatePositionStrategy="always"
				// The background closes it with a click: closing on the press would let the rest of the
				// gesture reach what is under it.
				onPointerDownOutside={(outside) => outside.preventDefault()}
				// Its own name: Radix would take it from the anchor.
				aria-labelledby={undefined}
				aria-label={s.messageOptions}
				align="start"
				sideOffset={0}
				// Opacity alone: a menu that grows or slides would leave its message.
				className="w-50 duration-150 data-[side=bottom]:slide-in-from-top-0! data-[state=closed]:zoom-out-100! data-[state=open]:zoom-in-100!"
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
