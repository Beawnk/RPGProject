import type { ReactNode } from "react";

/** First line of a message, in the story and in the Conversa: author, type, time. */
export function MessageHeader({ children }: { children: ReactNode }) {
	return (
		<header className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-sm">{children}</header>
	);
}

export function HeaderDot() {
	return (
		<span className="text-muted-foreground" aria-hidden="true">
			·
		</span>
	);
}

/** A name without spaces wraps inside the header instead of pushing the time out. */
export function AuthorName({ name }: { name: string }) {
	return <span className="min-w-0 font-semibold text-foreground wrap-anywhere">{name}</span>;
}
