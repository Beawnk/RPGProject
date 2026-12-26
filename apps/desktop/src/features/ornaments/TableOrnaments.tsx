import { useMediaQuery } from "@/lib/useMediaQuery";
import { DimMoon, HeaderMoon, Hills, Lantern, MarginStars, Meteor, Star } from "./drawings";

/** From 1192px on the table has the drawings of a computer: the single change of set (UI-SPEC). */
const TABLE_WIDE = "(min-width: 74.5rem)";

/**
 * What every root of an ornament of the table is: decoration, behind what its isolated parent holds,
 * and out of the pointer's way. The callers mount them only while the person keeps "Enfeites" on.
 */
const LAYER = "ornament pointer-events-none absolute -z-10";

/** x, y and scale in the 340 x 52 drawing of the header. */
const HEADER_STARS = [
	["22", "14", 0.6],
	["64", "36", 0.45],
	["104", "12", 0.8],
	["150", "30", 0.5],
	["186", "16", 0.55],
	["292", "34", 0.6],
	["322", "12", 0.75],
] as const;

/** x, y and scale in the margins of the feed, clear of the column of text. */
const FEED_STARS = [
	["3.2%", "18%", 0.9],
	["6.4%", "33%", 0.6],
	["2.4%", "52%", 0.7],
	["6.2%", "70%", 0.55],
	["95.6%", "14%", 0.7],
	["92.8%", "30%", 0.95],
	["97.4%", "47%", 0.6],
	["94.2%", "63%", 0.7],
] as const;

/** The sky of the table's header (D-08); below 1192px the header has none. */
export function HeaderSky() {
	if (!useMediaQuery(TABLE_WIDE, true)) return null;
	return (
		<div aria-hidden="true" className={`${LAYER} header-sky overflow-hidden`}>
			<svg className="stars" viewBox="0 0 340 52">
				{HEADER_STARS.map(([x, y, scale]) => (
					<Star key={x} x={x} y={y} scale={scale} />
				))}
			</svg>
			<Meteor />
			<HeaderMoon />
		</div>
	);
}

/**
 * Behind the story, the same with the feed full, empty, loading or with an error to open: hills from
 * 1192px on (D-08), stars in the margins and the dim moon below (D-10).
 */
export function FeedOrnaments() {
	const wide = useMediaQuery(TABLE_WIDE, true);
	return (
		<div aria-hidden="true" className={`${LAYER} feed-sky inset-0 overflow-hidden`}>
			{wide ? (
				<>
					<svg className="stars stars-feed">
						{FEED_STARS.map(([x, y, scale]) => (
							<Star key={x} x={x} y={y} scale={scale} />
						))}
					</svg>
					<Hills />
				</>
			) : (
				<>
					<svg className="stars">
						<MarginStars />
					</svg>
					<DimMoon />
				</>
			)}
		</div>
	);
}

/** The lantern at the foot of the rail, in every width; it follows the rail. */
export function RailLantern() {
	return (
		<div aria-hidden="true" className={`${LAYER} rail-lantern`}>
			<Lantern />
		</div>
	);
}
