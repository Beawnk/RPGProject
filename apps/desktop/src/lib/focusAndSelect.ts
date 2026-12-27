/**
 * The `ref` of a box that appears already selected, ready for Ctrl+C. It lives outside the
 * component on purpose: a function written in the JSX is new on every render, so React would call
 * it again and the box would take the focus back each time somebody wrote in the table.
 */
export function focusAndSelect(element: HTMLTextAreaElement | null): void {
	element?.focus();
	element?.select();
}
