export type TailwindBreakpoint = keyof typeof tailwindBreakpoint

export const tailwindBreakpoint = {
  sm: "sm",

  md: "md",

  lg: "lg",

  xl: "xl",

  "2xl": "2xl",

  "3xl": "3xl",
} as const

export const tailwindBreakpointW: Record<TailwindBreakpoint, string> = {
  sm: "40rem",
  md: "48rem",
  lg: "64rem",
  xl: "80rem",
  "2xl": "160rem",
  "3xl": "240rem",
} as const

export function tableColumnAmountToTailwindBreakpoint(
  columns: number,
  sm = 3,
  columnsStepSize = 1,
): TailwindBreakpoint {
  const v = columns - sm
  if (v === columnsStepSize) return tailwindBreakpoint.md
  if (v === columnsStepSize * 2) return tailwindBreakpoint.lg
  if (v >= columnsStepSize * 3) return tailwindBreakpoint.xl
  return tailwindBreakpoint.sm
}
