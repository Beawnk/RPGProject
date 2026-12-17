import { ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { strings } from "@/strings";

/**
 * UI-SPEC "Rolagem": floating accent button, centered above the composer, shown when a message
 * arrives while the reader is further up. 150ms fade in, none under prefers-reduced-motion.
 */
export function NewMessagesButton({ onClick }: { onClick: () => void }) {
	return (
		<div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
			<Button
				onClick={onClick}
				className="pointer-events-auto rounded-full bg-primary text-primary-foreground shadow-md motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150"
			>
				<ArrowDown aria-hidden="true" />
				{strings.feed.newMessages}
			</Button>
		</div>
	);
}
