import { KeyRound, Plus } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AppMenu } from "@/features/menu/AppMenu";
import { strings } from "@/strings";

const s = strings.welcome;

/** One big choice button of S1: icon, title (Label 600) and description (Label 400). */
const optionClass =
	"h-auto min-h-18 w-full justify-start gap-4 p-4 text-left whitespace-normal [&_svg:not([class*='size-'])]:size-5";

/**
 * S1 Boas-vindas (UI-SPEC): the first screen of a device without tables. "Entrar com código"
 * comes first and takes the focus, because most of the group are players.
 */
export function WelcomeScreen() {
	const joinRef = useRef<HTMLAnchorElement>(null);

	useEffect(() => {
		joinRef.current?.focus();
	}, []);

	return (
		<div className="relative">
			{/* First in the document, so first in the Tab order; the focus still starts below. */}
			<AppMenu className="absolute top-1 right-4" />
			<main className="flex min-h-svh justify-center px-4 pt-12 [@media(min-height:768px)]:pt-16">
				<Card className="h-fit w-full max-w-[440px]">
					<CardContent className="flex flex-col gap-6">
						<div className="flex flex-col gap-2">
							<p className="text-sm font-semibold tracking-(--tracking-title) text-muted-foreground">
								{strings.app.name}
							</p>
							<h1 className="text-2xl font-semibold tracking-(--tracking-display)">{s.title}</h1>
							<p className="text-muted-foreground">{s.body}</p>
						</div>
						<div className="flex flex-col gap-4">
							<Button asChild className={optionClass}>
								<Link ref={joinRef} to="/entrar">
									<KeyRound aria-hidden="true" />
									<span className="flex flex-col gap-1">
										<span className="text-sm font-semibold">{s.joinTitle}</span>
										<span className="text-sm font-normal">{s.joinDescription}</span>
									</span>
								</Link>
							</Button>
							<Button asChild variant="outline" className={optionClass}>
								<Link to="/criar">
									<Plus aria-hidden="true" />
									<span className="flex flex-col gap-1">
										<span className="text-sm font-semibold">{s.createTitle}</span>
										<span className="text-sm font-normal">{s.createDescription}</span>
									</span>
								</Link>
							</Button>
						</div>
					</CardContent>
				</Card>
			</main>
		</div>
	);
}
