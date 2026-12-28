import { cn } from "cn"

// Where the three dots sit: beside a text, and alone in a button (Phase 2.1 UI-SPEC
// "Carregando: três pontinhos").
const NARROW = [2.5, 8, 13.5]
const WIDE = [5, 12, 19]

function LoadingDots({
  wide = false,
  className,
}: {
  wide?: boolean
  className?: string
}) {
  return (
    <svg
      data-slot="loading-dots"
      aria-hidden="true"
      viewBox={wide ? "0 0 24 16" : "0 0 16 16"}
      fill="currentColor"
      // The size is written as a class: Button forces 16 × 16 on an icon without one.
      className={cn(wide ? "size-4 w-6" : "size-4", className)}
    >
      {(wide ? WIDE : NARROW).map((cx) => (
        <circle key={cx} className="loading-dot" cx={cx} cy={8} r={1.5} />
      ))}
    </svg>
  )
}

export { LoadingDots }
