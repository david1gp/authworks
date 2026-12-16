export const authenticatedCardClasses = {
  card: "relative flex min-w-0 flex-col gap-1.5 rounded-panel border border-line bg-background p-3 compact:p-2.5 text-start shadow-panel",
  cardInteractive: "cursor-pointer transition-colors hover:border-line-strong hover:bg-surface",
  /**
   * Card grid: wrapping flex row where every card is at least 260px and grows, so the last (short) row
   * stretches across the width instead of leaving empty tracks.
   */
  list: "flex min-w-0 flex-wrap items-start gap-3 [&>*]:min-w-[min(100%,260px)] [&>*]:flex-[1_1_260px]",
  /** Stat tile grid: same wrapping behaviour with a 180px minimum. */
  statGrid: "flex min-w-0 flex-wrap items-stretch gap-3 [&>*]:min-w-[min(100%,180px)] [&>*]:flex-[1_1_180px]",
} as const
