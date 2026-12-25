/**
 * The ornaments of the screens outside the table (Phase 2.2 D-09): decoration only, fixed to the
 * window and behind everything. Whoever turns "Enfeites" off does not get it hidden: it is not
 * mounted. Sizes and places are in ornaments.css.
 *
 * It needs an isolated parent: at a negative z-index it would go behind the sky of the page.
 */
export function OutsideSky() {
	return (
		<div
			aria-hidden="true"
			className="ornament outside-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden"
		>
			<svg className="moon" viewBox="0 0 48 48">
				<path d="M20 6a18 18 0 1 0 17 26A15 15 0 0 1 20 6Z" />
			</svg>
		</div>
	);
}
