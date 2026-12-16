export const authenticatedCardClasses = {
  card: "relative flex min-w-0 flex-col gap-1.5 rounded-panel border border-line bg-background p-3 compact:p-2.5 text-start shadow-panel",
  cardInteractive: "cursor-pointer transition-colors hover:border-line-strong hover:bg-surface",
  /** Card grid: `auto-fill` columns of at least 260px. */
  list: "grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] items-start gap-3",
  /** Stat tile grid: `auto-fill` columns of at least 180px. */
  statGrid: "grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,180px),1fr))] items-stretch gap-3",
} as const
