import { Outlet } from "react-router";
import { OutsideSky } from "@/features/ornaments/OutsideSky";
import { useAppSelector } from "@/store/hooks";

/**
 * Every screen outside the table (Phase 2.2 D-09): one sky for all of them, so going from one to
 * another does not restart it. `isolate` keeps the ornaments, at a negative z-index, between the
 * sky of the page (body::before) and the screen; without it they are painted behind that sky.
 */
export function OutsideLayout() {
	const ornaments = useAppSelector((state) => state.preferences.ornaments);
	return (
		<div className="outside relative isolate min-h-svh">
			{ornaments && <OutsideSky />}
			<Outlet />
		</div>
	);
}
