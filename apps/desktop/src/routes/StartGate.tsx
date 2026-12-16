import { useEffect } from "react";
import { useNavigate } from "react-router";
import { getLastTableId } from "@/services/prefs";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { loadIdentity } from "@/store/identitySlice";

/**
 * First screen decision. Plan 01-08 replaces it with the full UI-SPEC tree (S1/S2/S4/S5).
 * Now: known device with a last table → that table; otherwise → "Criar uma mesa".
 */
export function StartGate() {
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const { status, checked } = useAppSelector((state) => state.identity);

	useEffect(() => {
		void dispatch(loadIdentity());
	}, [dispatch]);

	useEffect(() => {
		if (!checked) return;
		const lastTableId = getLastTableId();
		if (status === "ready" && lastTableId) navigate(`/mesa/${lastTableId}`, { replace: true });
		else navigate("/criar", { replace: true });
	}, [checked, status, navigate]);

	return null;
}
