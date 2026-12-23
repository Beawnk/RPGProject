/**
 * jsdom has no layout. This gives the message lists (role="log") one: a window of VIEWPORT px over
 * a column where every direct child is ROW px tall, except the loading blocks at an edge
 * (SKELETON px). scrollTop is kept per list and clamped like a browser does, also when the content
 * shrinks. The browser's own scroll anchoring is not simulated: the lists turn it off.
 */
export const VIEWPORT = 400;
export const ROW = 100;
export const SKELETON = 120;

const defaultHeight = (child: Element) =>
	child.getAttribute("data-testid") === "page-skeleton" ? SKELETON : ROW;

const childrenOf = (list: Element) => [...(list.firstElementChild?.children ?? [])];

const PATCHED = [
	"scrollHeight",
	"clientHeight",
	"scrollTop",
	"scrollTo",
	"getBoundingClientRect",
] as const;

/**
 * Installs the layout and returns the options of every scrollTo, and how to remove it all.
 * `special` gives another height to some of the children (null: the usual one).
 */
export function fakeListLayout(
	viewport = VIEWPORT,
	special: (child: Element) => number | null = () => null,
) {
	const heightOf = (child: Element) => special(child) ?? defaultHeight(child);
	const tops = new WeakMap<Element, number>();
	const scrollToCalls: ScrollToOptions[] = [];
	const isList = (element: Element) => element.getAttribute("role") === "log";
	const contentOf = (list: Element) =>
		childrenOf(list).reduce((total, child) => total + heightOf(child), 0);
	const topOf = (list: Element) =>
		Math.max(0, Math.min(tops.get(list) ?? 0, contentOf(list) - viewport));

	Object.defineProperties(HTMLElement.prototype, {
		scrollHeight: {
			configurable: true,
			get(this: HTMLElement) {
				return isList(this) ? Math.max(contentOf(this), viewport) : 0;
			},
		},
		clientHeight: {
			configurable: true,
			get(this: HTMLElement) {
				return isList(this) ? viewport : 0;
			},
		},
		scrollTop: {
			configurable: true,
			get(this: HTMLElement) {
				return topOf(this);
			},
			set(this: HTMLElement, value: number) {
				tops.set(this, Math.max(0, Math.min(value, contentOf(this) - viewport)));
			},
		},
		// Any behavior but "smooth" jumps at once; a glide leaves its frames to the test.
		scrollTo: {
			configurable: true,
			writable: true,
			value(this: HTMLElement, options: ScrollToOptions) {
				scrollToCalls.push(options);
				if (options.behavior !== "smooth") this.scrollTop = options.top ?? this.scrollTop;
			},
		},
		getBoundingClientRect: {
			configurable: true,
			writable: true,
			value(this: HTMLElement): DOMRect {
				if (isList(this)) return new DOMRect(0, 0, 0, viewport);
				const list = this.closest('[role="log"]');
				if (!list) return new DOMRect();
				let y = -topOf(list);
				for (const child of childrenOf(list)) {
					if (child.contains(this)) return new DOMRect(0, y, 0, heightOf(child));
					y += heightOf(child);
				}
				return new DOMRect();
			},
		},
	});
	return {
		scrollToCalls,
		restore() {
			for (const key of PATCHED) {
				delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
			}
		},
	};
}
