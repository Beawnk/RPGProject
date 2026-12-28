import { render, screen } from "@testing-library/react";
import { cn } from "cn";
import { describe, expect, it } from "vitest";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { strings } from "@/strings";

const s = strings.chapters;

// D-25: shadcn components merge Tailwind classes, so a className passed by a
// screen must win over the component's base class in the same group.
describe("class merging", () => {
	it("lets a className override win over the Input base height", () => {
		const { container } = render(<Input className="h-11" />);
		const input = container.querySelector("input");

		expect(input).not.toBeNull();
		expect(input?.classList.contains("h-11")).toBe(true);
		expect(input?.classList.contains("w-full")).toBe(true);
		expect(input?.classList.contains("h-9")).toBe(false);
	});

	it("lets a className win over the button's base in a confirmation (red stays red)", () => {
		render(
			<AlertDialog open>
				<AlertDialogContent aria-describedby={undefined}>
					<AlertDialogTitle>{s.closeTitle(1)}</AlertDialogTitle>
					<AlertDialogCancel className="h-11">{s.keepOpen}</AlertDialogCancel>
					<AlertDialogAction className="h-11 bg-destructive-strong">
						{s.confirmClose}
					</AlertDialogAction>
				</AlertDialogContent>
			</AlertDialog>,
		);
		const action = screen.getByRole("button", { name: s.confirmClose });
		expect(action).toHaveClass("h-11", "bg-destructive-strong");
		expect(action).not.toHaveClass("bg-primary");
		expect(action).not.toHaveClass("h-9");
		const cancel = screen.getByRole("button", { name: s.keepOpen });
		expect(cancel).toHaveClass("h-11");
		expect(cancel).not.toHaveClass("h-9");
	});

	it("keeps the later class of the same group", () => {
		const classes = cn("h-9 px-3", "h-11").split(" ");

		expect(classes).toContain("h-11");
		expect(classes).toContain("px-3");
		expect(classes).not.toContain("h-9");
	});

	it("drops falsy values", () => {
		expect(cn("text-sm", false, null, undefined, "")).toBe("text-sm");
	});

	// Phase 2.2: the framed surfaces rely on these forms replacing the standard class.
	it.each([
		["rounded-md", "rounded-(--radius-dialog)"],
		["shadow-xs", "shadow-(--shadow-panel)"],
		["border-border", "border-frame"],
	])("keeps only the second of %s and %s", (base, override) => {
		expect(cn(base, override)).toBe(override);
	});
});

// Phase 2.1: what a finger hits grows with an invisible `after:`, never the drawing. The browser
// proves where the press lands (scripts/ui-measure.mjs, mode `phone`); here, which classes win.
describe("touch area of the Button", () => {
	const classesOf = (element: React.ReactElement) => {
		render(element);
		return screen.getByRole("button");
	};
	const TALL = ["pointer-coarse:after:h-11", "pointer-coarse:after:inset-x-0"];
	const SQUARE = "pointer-coarse:after:size-11";

	it.each(["default", "sm", "lg"] as const)("gives 44px of height to the size %s", (size) => {
		const button = classesOf(<Button size={size}>{s.keepOpen}</Button>);
		expect(button).toHaveClass("relative", "pointer-coarse:after:absolute", ...TALL);
		expect(button).not.toHaveClass(SQUARE);
	});

	it.each(["icon", "icon-sm", "icon-lg"] as const)("gives 44 × 44 to the size %s", (size) => {
		const button = classesOf(<Button size={size} aria-label={s.keepOpen} />);
		expect(button).toHaveClass("relative", "pointer-coarse:after:absolute", SQUARE);
	});

	it("gives a text button only 24px, unless the call site asks for more", () => {
		const link = classesOf(
			<Button variant="link" className="h-auto p-0">
				{s.keepOpen}
			</Button>,
		);
		expect(link).toHaveClass("pointer-coarse:after:h-6");
		expect(link).not.toHaveClass("pointer-coarse:after:h-11");
	});

	it("lets the call site of a lone text button take the 44px", () => {
		const link = classesOf(
			<Button variant="link" className="pointer-coarse:after:h-11">
				{s.keepOpen}
			</Button>,
		);
		expect(link).toHaveClass("pointer-coarse:after:h-11");
		expect(link).not.toHaveClass("pointer-coarse:after:h-6");
	});

	it("still lets a screen place a button absolutely", () => {
		const button = classesOf(<Button className="absolute top-1 right-4">{s.keepOpen}</Button>);
		expect(button).toHaveClass("absolute");
		expect(button).not.toHaveClass("relative");
	});
});

const box = (slot: string) => document.querySelector(`[data-slot="${slot}"]`);
const frame = ["border-frame", "inset-ring-2", "inset-ring-frame"];

// D-01: whatever opens over the screen is a framed panel, never drawn with the page background.
describe("surfaces over the screen", () => {
	it("an open dialog keeps the look with a screen's own width and padding", () => {
		render(
			<Dialog open>
				<DialogContent aria-describedby={undefined} className="max-w-[480px] p-6 sm:max-w-[480px]">
					<DialogTitle>{s.closeTitle(1)}</DialogTitle>
				</DialogContent>
			</Dialog>,
		);
		expect(box("dialog-content")).toHaveClass(
			...frame,
			"border",
			"bg-popover",
			"rounded-(--radius-dialog)",
			"shadow-(--shadow-dialog)",
			"max-w-[480px]",
			"p-6",
		);
		expect(box("dialog-content")).not.toHaveClass("bg-background");
		// The base focus rule draws the outline of the close button.
		expect(screen.getByRole("button", { name: strings.common.close })).not.toHaveClass(
			"focus:outline-hidden",
			"focus:ring-2",
		);
	});

	it("an open confirmation has the same look", () => {
		render(
			<AlertDialog open>
				<AlertDialogContent aria-describedby={undefined}>
					<AlertDialogTitle>{s.closeTitle(1)}</AlertDialogTitle>
				</AlertDialogContent>
			</AlertDialog>,
		);
		expect(box("alert-dialog-content")).toHaveClass(
			...frame,
			"border",
			"bg-popover",
			"rounded-(--radius-dialog)",
			"shadow-(--shadow-dialog)",
		);
		expect(box("alert-dialog-content")).not.toHaveClass("bg-background");
	});

	it("an open sheet is framed on its left edge only", () => {
		render(
			<Sheet open>
				<SheetContent aria-describedby={undefined}>
					<SheetTitle>{s.closeTitle(1)}</SheetTitle>
				</SheetContent>
			</Sheet>,
		);
		expect(box("sheet-content")).toHaveClass(
			"bg-sidebar",
			"rounded-l-xl",
			"border-l",
			"border-frame",
			"inset-shadow-[2px_0_0_var(--frame)]",
			"shadow-(--shadow-dialog)",
		);
		expect(box("sheet-content")).not.toHaveClass("bg-background", "shadow-lg", "inset-ring-2");
		expect(screen.getByRole("button", { name: strings.common.close })).not.toHaveClass(
			"focus:outline-hidden",
			"focus:ring-2",
		);
	});
});
