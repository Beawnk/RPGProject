import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

// With a finger (pointer: coarse) an invisible `after:` takes the press around the button: 44px of
// height, and of width too on an icon button, centred on what is drawn, border or not. It changes no
// drawn size. `before:` is left to whoever draws with it (the button of the rail).
const TOUCH_TALL =
  "pointer-coarse:after:inset-x-0 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:-translate-y-1/2"
const TOUCH_SQUARE =
  "pointer-coarse:after:top-1/2 pointer-coarse:after:left-1/2 pointer-coarse:after:size-11 pointer-coarse:after:-translate-1/2"

const buttonVariants = cva(
  "relative pointer-coarse:after:absolute inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-semibold whitespace-nowrap transition-all disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-(--glow-primary) inset-ring-3 inset-ring-primary-edge hover:bg-primary/90 disabled:shadow-none",
        destructive:
          "bg-destructive-strong text-destructive-strong-foreground inset-ring-3 inset-ring-destructive-edge hover:bg-destructive-strong/90",
        outline:
          "border border-frame bg-card inset-ring-2 inset-ring-frame hover:bg-accent hover:text-accent-foreground [&>svg:first-of-type]:text-outline-icon",
        secondary:
          "bg-card text-secondary-foreground inset-ring-3 inset-ring-frame hover:bg-accent",
        ghost:
          "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: `h-9 px-4 py-2 has-[>svg]:px-3 ${TOUCH_TALL}`,
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: `h-8 gap-1.5 rounded-md px-3 has-[>svg]:px-2.5 ${TOUCH_TALL}`,
        lg: `h-10 rounded-md px-6 has-[>svg]:px-4 ${TOUCH_TALL}`,
        icon: `size-9 ${TOUCH_SQUARE}`,
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": `size-8 ${TOUCH_SQUARE}`,
        "icon-lg": `size-10 ${TOUCH_SQUARE}`,
      },
    },
    // A text button has close neighbours: only what completes 24px (WCAG 2.5.8), so it never covers
    // the text beside it. Where nothing is near, the call site asks for more.
    compoundVariants: [{ variant: "link", class: "pointer-coarse:after:h-6" }],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
