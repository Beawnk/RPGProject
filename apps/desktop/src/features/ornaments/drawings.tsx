/**
 * The drawings of the ornaments, copied from the author's sketches. Only shapes are here: colors,
 * places and movement are in ornaments.css, by class.
 */

const STAR = "M0-5C.5-1 1-.5 5 0 1 .5.5 1 0 5-.5 1-1 .5-5 0-1-.5-.5-1 0-5Z";
const MOON = "M20 6a18 18 0 1 0 17 26A15 15 0 0 1 20 6Z";
const METEOR = "M20 8l34 11";
/* The moon of the header, in the 340 x 52 drawing of sketch 001. */
const HEADER_MOON = "M250 9a17 17 0 1 0 15.5 24A14 14 0 0 1 250 9Z";
/* The lantern of the rail, in a drawing of 28 x 46: handle, posts, top and foot, two flames. */
const LANTERN_HANDLE = "M8 12a6 7 0 0 1 12 0";
const LANTERN_POSTS = "M7 17v21M21 17v21";
const LANTERN_CAPS = "M8 12h12l3 5H5ZM5 38h18l2 4H3Z";
const FLAME_OUTER = "M14 21c3 4 4 6.5 4 9a4 4 0 0 1-8 0c0-2.5 1-5 4-9Z";
const FLAME_CORE = "M14 27c1.5 2 2 3 2 4a2 2 0 0 1-4 0c0-1 .5-2 2-4Z";

/* The hills of sketch 001, in a drawing of 904 × 120: the far one, and the near one with the house. */
const FAR_HILL =
	"M0 120L0 65.9L8 68.4L16 70.7L24 72.8L32 74.6L40 76.1L48 77.2L56 78L64 78.3L72 78.2L80 77.7L88 76.8L96 75.6L104 74.2L112 72.5L120 70.7L128 68.8L136 67L144 65.2L152 63.6L160 62.1L168 60.9L176 59.9L184 59.2L192 58.7L200 58.5L208 58.5L216 58.7L224 59L232 59.3L240 59.6L248 59.9L256 60L264 60L272 59.7L280 59.2L288 58.4L296 57.3L304 56L312 54.4L320 52.6L328 50.7L336 48.6L344 46.5L352 44.5L360 42.6L368 40.9L376 39.5L384 38.3L392 37.6L400 37.2L408 37.2L416 37.7L424 38.6L432 39.9L440 41.5L448 43.4L456 45.5L464 47.8L472 50.1L480 52.5L488 54.8L496 57L504 58.9L512 60.6L520 62.1L528 63.2L536 64L544 64.5L552 64.7L560 64.7L568 64.5L576 64.2L584 63.7L592 63.3L600 62.9L608 62.6L616 62.4L624 62.4L632 62.7L640 63.2L648 63.9L656 64.9L664 66L672 67.3L680 68.8L688 70.2L696 71.7L704 73.1L712 74.3L720 75.3L728 76L736 76.4L744 76.4L752 76L760 75.2L768 74.1L776 72.5L784 70.6L792 68.4L800 66L808 63.5L816 60.8L824 58.2L832 55.6L840 53.2L848 51L856 49L864 47.4L872 46.1L880 45.2L888 44.7L896 44.5L904 44.6L904 120ZM90 64.9L91.9 71L88.1 71ZM90 68.4L92.6 74.6L87.4 74.6ZM90 71.9L93.4 78.1L86.6 78.1ZM89 77.8h2V79.6h-2ZM130 51.5L132.5 59.8L127.5 59.8ZM130 56.3L133.6 64.6L126.5 64.6ZM130 61L134.6 69.4L125.4 69.4ZM129 69h2V71.4h-2ZM187.3 43.5L189.6 51.3L184.9 51.3ZM187.3 48L190.5 55.7L184 55.7ZM187.3 52.4L191.5 60.1L183 60.1ZM186.3 59.8h2V62h-2ZM239.3 46.7L241.3 53.4L237.3 53.4ZM239.3 50.5L242.1 57.2L236.4 57.2ZM239.3 54.3L242.9 61L235.6 61ZM238.3 60.7h2V62.6h-2ZM283.4 41.5L286 50.1L280.9 50.1ZM283.4 46.4L287.1 55L279.8 55ZM283.4 51.3L288.1 59.8L278.8 59.8ZM282.4 59.4h2V61.9h-2ZM314 41.4L315.9 48L312 48ZM314 45.2L316.7 51.7L311.2 51.7ZM314 48.9L317.5 55.4L310.4 55.4ZM313 55.1h2V57h-2ZM370.5 23.7L373 32L368 32ZM370.5 28.5L374 36.7L367 36.7ZM370.5 33.2L375 41.5L365.9 41.5ZM369.5 41.1h2V43.4h-2ZM401.1 23.1L403.3 30.3L398.9 30.3ZM401.1 27.2L404.1 34.4L398 34.4ZM401.1 31.3L405 38.5L397.2 38.5ZM400.1 38.1h2V40.2h-2ZM471.9 34.9L474.2 42.6L469.6 42.6ZM471.9 39.3L475.1 46.9L468.7 46.9ZM471.9 43.7L476.1 51.3L467.7 51.3ZM470.9 50.9h2V53.1h-2ZM506.3 43.6L508.7 51.5L504 51.5ZM506.3 48.1L509.7 56L503 56ZM506.3 52.6L510.7 60.6L502 60.6ZM505.3 60.2h2V62.5h-2ZM580.5 50.4L582.6 57.3L578.4 57.3ZM580.5 54.3L583.4 61.3L577.5 61.3ZM580.5 58.3L584.3 65.3L576.7 65.3ZM579.5 64.9h2V66.9h-2ZM651.9 53.2L653.7 59.1L650.1 59.1ZM651.9 56.6L654.5 62.5L649.4 62.5ZM651.9 60L655.2 65.9L648.7 65.9ZM650.9 65.6h2V67.3h-2ZM714.9 57.2L717.5 65.8L712.3 65.8ZM714.9 62.1L718.6 70.7L711.3 70.7ZM714.9 67L719.6 75.6L710.2 75.6ZM713.9 75.2h2V77.7h-2ZM788.6 56.1L790.7 62.9L786.5 62.9ZM788.6 60L791.5 66.9L785.7 66.9ZM788.6 63.9L792.3 70.8L784.8 70.8ZM787.6 70.4h2V72.4h-2Z";
const NEAR_HILL =
	"M0 120L0 100.2L8 100.2L16 100L24 99.7L32 99.3L40 98.8L48 98.1L56 97.3L64 96.4L72 95.5L80 94.5L88 93.4L96 92.4L104 91.4L112 90.4L120 89.5L128 88.6L136 87.9L144 87.3L152 86.8L160 86.4L168 86.1L176 86L184 86L192 86L200 86.2L208 86.4L216 86.7L224 86.9L232 87.2L240 87.5L248 87.8L256 88L264 88.1L272 88.1L280 88.1L288 88L296 87.8L304 87.5L312 87.2L320 86.8L328 86.4L336 86L344 85.5L352 85.1L360 84.8L368 84.5L376 84.3L384 84.2L392 84.2L400 84.3L408 84.6L416 85L424 85.5L432 86.2L440 86.9L448 87.8L456 88.8L464 89.8L472 90.8L480 91.8L488 92.9L496 93.9L504 94.8L512 95.7L520 96.4L528 97.1L536 97.6L544 98L552 98.3L560 98.5L568 98.5L576 98.4L584 98.3L592 98.1L600 97.8L608 97.5L616 97.1L624 96.8L632 96.5L640 96.3L648 96.1L656 96L664 96L672 96L680 96.1L688 96.3L696 96.6L704 97L712 97.3L720 97.7L728 98.1L736 98.5L744 98.9L752 99.1L760 99.3L768 99.5L776 99.5L784 99.3L792 99.1L800 98.7L808 98.2L816 97.5L824 96.8L832 95.9L840 95L848 94L856 93L864 91.9L872 90.9L880 89.9L888 88.9L896 88L904 87.3L904 120ZM12 79.1L15 89.2L9 89.2ZM12 84.9L16.3 94.9L7.7 94.9ZM12 90.6L17.5 100.7L6.5 100.7ZM11 100.2h2V103.1h-2ZM26 71.5L29.9 84.6L22.1 84.6ZM26 79L31.6 92L20.4 92ZM26 86.4L33.2 99.5L18.8 99.5ZM25 98.9h2V102.6h-2ZM38 72.9L41.7 85.1L34.3 85.1ZM38 79.9L43.2 92.1L32.8 92.1ZM38 86.8L44.7 99L31.3 99ZM37 98.4h2V101.9h-2ZM54 75.8L57.1 86.2L50.9 86.2ZM54 81.7L58.4 92.1L49.6 92.1ZM54 87.7L59.7 98L48.3 98ZM53 97.5h2V100.5h-2ZM70 60.9L74.8 76.8L65.2 76.8ZM70 70L76.7 85.9L63.3 85.9ZM70 79.1L78.7 94.9L61.3 94.9ZM69 94.2h2V98.7h-2ZM196 58.6L199.9 71.4L192.1 71.4ZM196 65.9L201.4 78.7L190.6 78.7ZM196 73.2L203 86L189 86ZM195 85.4h2V89.1h-2ZM330 57L334.1 70.6L325.9 70.6ZM330 64.8L335.8 78.3L324.2 78.3ZM330 72.5L337.4 86.1L322.6 86.1ZM329 85.4h2V89.3h-2ZM344 57.1L348 70.3L340 70.3ZM344 64.6L349.6 77.8L338.4 77.8ZM344 72.2L351.2 85.4L336.8 85.4ZM343 84.8h2V88.5h-2ZM480 63.3L484 76.5L476 76.5ZM480 70.9L485.6 84.1L474.4 84.1ZM480 78.4L487.3 91.7L472.7 91.7ZM479 91.1h2V94.8h-2ZM610 71.9L613.6 83.8L606.4 83.8ZM610 78.7L615.1 90.7L604.9 90.7ZM610 85.6L616.6 97.5L603.4 97.5ZM609 97h2V100.4h-2ZM626 72.3L629.5 83.8L622.5 83.8ZM626 78.8L630.9 90.4L621.1 90.4ZM626 85.4L632.3 97L619.7 97ZM625 96.4h2V99.7h-2ZM740 66.3L744.5 81.2L735.5 81.2ZM740 74.8L746.3 89.7L733.7 89.7ZM740 83.3L748.1 98.2L731.9 98.2ZM739 97.4h2V101.7h-2ZM756 76L759.3 87L752.7 87ZM756 82.3L760.7 93.3L751.3 93.3ZM756 88.6L762 99.6L750 99.6ZM755 99.1h2V102.3h-2ZM806 71.2L809.8 83.9L802.2 83.9ZM806 78.5L811.4 91.1L800.6 91.1ZM806 85.7L812.9 98.3L799.1 98.3ZM805 97.7h2V101.3h-2ZM818 67L822.2 81L813.8 81ZM818 75L824 89L812 89ZM818 83L825.7 97L810.3 97ZM817 96.4h2V100.4h-2ZM890 54.5L894.7 70.1L885.3 70.1ZM890 63.4L896.6 79L883.4 79ZM890 72.3L898.6 88L881.4 88ZM889 87.2h2V91.7h-2ZM900 60.5L903.8 73.2L896.2 73.2ZM900 67.7L905.4 80.4L894.6 80.4ZM900 75L906.9 87.6L893.1 87.6ZM899 87h2V90.6h-2ZM836 95.2V71.2L832 72.2L850 55.2L868 72.2L864 71.2V95.2ZM863 95.2V53.2L872 39.2L881 53.2V95.2ZM841 64.2V52.2h5V64.2Z";

type StarProps = {
	/** Where the star is, in the drawing that holds it. */
	x: string;
	y: string;
	scale: number;
	/** A step away from `x`, for a star measured from the right edge. */
	dx?: number;
	className?: string;
};

export function Star({ x, y, scale, dx = 0, className }: StarProps) {
	return (
		<svg x={x} y={y} overflow="visible" className={className}>
			<path className="star" d={STAR} transform={`translate(${dx} 0) scale(${scale})`} />
		</svg>
	);
}

/** Six stars in the margins of a narrow window, 8px from the left or from the right edge. */
export function MarginStars() {
	return (
		<>
			<Star x="8" y="9%" scale={0.6} />
			<Star x="8" y="52%" scale={0.5} />
			<Star x="8" y="80%" scale={0.55} />
			<Star x="100%" y="24%" scale={0.5} dx={-8} />
			<Star x="100%" y="38%" scale={0.5} dx={-8} />
			<Star x="100%" y="66%" scale={0.55} dx={-8} />
		</>
	);
}

export function Moon() {
	return (
		<svg className="moon" viewBox="0 0 48 48">
			<path d={MOON} />
		</svg>
	);
}

/** The shooting star. */
export function Meteor() {
	return (
		<svg className="meteor" viewBox="0 0 200 80">
			<path d={METEOR} />
		</svg>
	);
}

/** The moon where the header has it: the whole 340 x 52 box, so the glow has room around it. */
export function HeaderMoon() {
	return (
		<svg className="moon" viewBox="0 0 340 52">
			<path d={HEADER_MOON} />
		</svg>
	);
}

/**
 * The still lantern, with its glow, and the two flames. Each flame is a root `svg` over it, at its
 * own place in the 28 x 46 drawing: it changes scale, and nothing with a filter may.
 */
export function Lantern() {
	return (
		<>
			<svg className="lantern-body" viewBox="0 0 28 46">
				<path className="lantern-line" d={LANTERN_HANDLE} />
				<path d={LANTERN_CAPS} />
				<path className="lantern-line" d={LANTERN_POSTS} />
				<rect className="lantern-glass" x="7" y="17" width="14" height="21" />
			</svg>
			<svg className="flame flame-outer" viewBox="10 21 8 13">
				<path d={FLAME_OUTER} />
			</svg>
			<svg className="flame flame-core" viewBox="12 27 4 6">
				<path d={FLAME_CORE} />
			</svg>
		</>
	);
}

/** The four small stars around the dim moon: where, and how big. */
const DIM_STARS = [
	"translate(-34 4)",
	"translate(-14 34) scale(.7)",
	"translate(58 -8) scale(.8)",
	"translate(-62 26) scale(.7)",
];

/** The moon at the back of a narrow feed (sketch 002): one dim color, without glow or movement. */
export function DimMoon() {
	return (
		<svg className="dim-moon" viewBox="-70 -20 140 80">
			<path d={MOON} />
			{DIM_STARS.map((transform) => (
				<path key={transform} d={STAR} transform={transform} />
			))}
		</svg>
	);
}

function Windows({ className }: { className: string }) {
	return (
		<g className={className}>
			<rect x="842" y="78.2" width="5" height="7" rx="1" />
			<rect x="853" y="78.2" width="5" height="7" rx="1" />
			<rect x="869" y="61.2" width="5" height="7" rx="1" />
		</g>
	);
}

/** A circle of smoke. Its own root `svg`: scaling a child of a drawing redraws it on every frame. */
function Puff() {
	return (
		<svg className="puff" viewBox="0 0 2 2">
			<circle cx="1" cy="1" r="1" />
		</svg>
	);
}

/** From back to front: the far hill, the smoke, the near hill with the house and its windows. */
export function Hills() {
	return (
		<div className="hills">
			<svg className="hill hill-far" viewBox="0 0 904 120">
				<path d={FAR_HILL} />
			</svg>
			<Puff />
			<Puff />
			<Puff />
			<svg className="hill hill-near" viewBox="0 0 904 120">
				<path d={NEAR_HILL} />
				{/* A still copy carries the glow; only the one on top dims, and it has no filter. */}
				<Windows className="window-glow" />
				<Windows className="window-light" />
			</svg>
		</div>
	);
}
