import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { AppMenu } from "@/features/menu/AppMenu";
import { getLastTableId } from "@/services/prefs";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { loadIdentity } from "@/store/identitySlice";
import { loadMyTables } from "@/store/tablesSlice";
import { strings } from "@/strings";
import { WelcomeScreen } from "./WelcomeScreen";

/**
 * First-open decision tree (UI-SPEC "Fluxo da primeira abertura", D-05, D-13). Invite links
 * never get here: the router sends `#/entrar/:code` straight to S2.
 * - device without a name (no token) → S1;
 * - a last opened table → that table (state fromStart: plan 01-09 falls back to S4 if it is gone);
 * - otherwise the device's tables: at least one → S4, none → S1.
 * A device whose identity check got no answer is treated as known: the next screen shows
 * the connection problem (plan 01-09).
 */
export function StartGate() {
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const { status, checked } = useAppSelector((state) => state.identity);
	const [welcome, setWelcome] = useState(false);

	useEffect(() => {
		void dispatch(loadIdentity());
	}, [dispatch]);

	useEffect(() => {
		if (!checked || status === "anonymous") return;
		const lastTableId = getLastTableId();
		if (lastTableId) {
			navigate(`/mesa/${lastTableId}`, { replace: true, state: { fromStart: true } });
			return;
		}
		let active = true;
		dispatch(loadMyTables())
			.unwrap()
			.then(
				({ tables }) => {
					if (!active) return;
					if (tables.length > 0) navigate("/mesas", { replace: true });
					else setWelcome(true);
				},
				// S4 draws the "could not load" state with its retry (plan 01-09).
				() => {
					if (active) navigate("/mesas", { replace: true });
				},
			);
		return () => {
			active = false;
		};
	}, [checked, status, dispatch, navigate]);

	if (checked && status === "anonymous") return <WelcomeScreen />;
	return welcome ? <WelcomeScreen /> : <StartLoading />;
}

/**
 * WR-58: what the window shows while the start decides (never an empty window). The "⋯" stays out
 * of the live region, or a screen reader would announce the button with "Conectando…".
 */
function StartLoading() {
	return (
		<div className="relative">
			<AppMenu className="absolute top-1 right-4" />
			<div
				role="status"
				className="flex h-svh items-center justify-center gap-2 text-sm text-muted-foreground"
			>
				<Loader2 className="size-4 animate-spin" aria-hidden="true" />
				{strings.start.connecting}
			</div>
		</div>
	);
}
