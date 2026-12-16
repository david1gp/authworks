import { classMerge } from "#ui/utils/classMerge.js"
import type { AuthenticatedButtonSize } from "./authenticatedButtonSize.js"
import type { AuthenticatedButtonVariant } from "./authenticatedButtonVariant.js"

const variants: Record<AuthenticatedButtonVariant, string> = {
  filledBlue: "bg-accent text-accent-contrast hover:bg-accent-hover",
  outline: "border border-line-strong bg-background text-foreground hover:bg-surface-hover",
  ghost: "text-foreground hover:bg-surface-hover",
  filledRed: "bg-danger text-white hover:bg-danger/90 dark:text-[var(--background)]",
  // The vendored `outlineRed` paints `text-red-500`, which fails contrast on the light surface.
  outlineRed: "border border-danger/40 bg-background text-danger hover:bg-danger-soft",
}

/** Complete native control classes, also usable by non-button dialog triggers. */
export function authenticatedButtonClassGet(
  variant: AuthenticatedButtonVariant = "ghost",
  size: AuthenticatedButtonSize = "md",
  iconOnly = false,
  ...customClasses: (string | boolean | undefined | null | 0)[]
) {
  return classMerge(
    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap transition-colors active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
    size === "sm"
      ? iconOnly
        ? "size-7 p-0 text-sm"
        : "h-7 px-3 text-sm"
      : iconOnly
        ? "size-9 compact:size-8 p-0 text-sm"
        : "h-9 compact:h-8 px-3.5 text-sm",
    variants[variant],
    ...customClasses,
  )
}
