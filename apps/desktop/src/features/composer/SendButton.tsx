import { cn } from "cn";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadingDots } from "@/components/ui/loading-dots";
import { strings } from "@/strings";

const s = strings.composer;

/**
 * "Enviar" of the story, and the icon button of the Conversa (`iconOnly`). While a message is on
 * its way the icon and the text stay in the page, invisible, and three dots are drawn over them,
 * so the width does not change (D-20). It refuses clicks then, but does not look turned off.
 */
export function SendButton({
	label,
	iconOnly = false,
	sending,
	disabled,
}: {
	/** The name of the button while it is not sending. */
	label: string;
	iconOnly?: boolean;
	sending: boolean;
	disabled: boolean;
}) {
	const hidden = sending ? "invisible" : undefined;
	return (
		<Button
			type="submit"
			variant={iconOnly ? "secondary" : "default"}
			size={iconOnly ? "icon" : "default"}
			// 4px below keeps the 36px button in the middle of a box of one line.
			className={cn("relative shrink-0", iconOnly && "mb-1", sending && "disabled:opacity-100")}
			aria-label={sending ? s.sending : label}
			aria-busy={sending || undefined}
			disabled={disabled || sending}
		>
			<Send aria-hidden="true" className={hidden} />
			{!iconOnly && <span className={hidden}>{s.send}</span>}
			{sending && <LoadingDots wide className="absolute inset-0 m-auto" />}
		</Button>
	);
}
