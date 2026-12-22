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
import { Input } from "@/components/ui/input";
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
});
