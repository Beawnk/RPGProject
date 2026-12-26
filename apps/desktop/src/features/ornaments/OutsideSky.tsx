import { Hills, Meteor, Moon, Star } from "./drawings";

/** x, y and scale of the stars of a wide window, all clear of the column of Minhas mesas. */
const WIDE_STARS = [
	["4%", "14%", 0.9],
	["10%", "34%", 0.6],
	["6%", "58%", 0.75],
	["17%", "20%", 0.55],
	["22%", "47%", 0.8],
	["13%", "72%", 0.55],
	["21%", "8%", 0.6],
	["78.5%", "12%", 0.55],
	["79%", "38%", 0.7],
	["91%", "46%", 0.9],
	["84%", "61%", 0.55],
	["95%", "24%", 0.6],
	["96%", "68%", 0.7],
	["80%", "74%", 0.5],
] as const;

/**
 * The ornaments of the screens outside the table (Phase 2.2 D-09): decoration only, fixed to the
 * window and behind everything. Whoever turns "Enfeites" off does not get it hidden: it is not
 * mounted. Places, colors and movement are in ornaments.css.
 *
 * It needs an isolated parent: at a negative z-index it would go behind the sky of the page.
 */
export function OutsideSky() {
	return (
		<div
			aria-hidden="true"
			className="ornament outside-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden"
		>
			<svg className="stars stars-wide">
				{WIDE_STARS.map(([x, y, scale]) => (
					<Star key={`${x} ${y}`} x={x} y={y} scale={scale} />
				))}
			</svg>
			<Moon />
			<Meteor />
			<Hills />
		</div>
	);
}
