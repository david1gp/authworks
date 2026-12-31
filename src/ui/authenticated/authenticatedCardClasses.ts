export const authenticatedCardClasses = {
  card: "relative flex min-w-0 flex-col gap-1.5 rounded-panel border border-line bg-background p-3 compact:p-2.5 text-start shadow-panel",
  cardInteractive: "cursor-pointer transition-colors hover:border-line-strong hover:bg-surface",
  list: "flex min-w-0 flex-wrap items-start gap-3 [&>*]:min-w-[min(100%,260px)] [&>*]:flex-[1_1_260px]",
  statGrid: "flex min-w-0 flex-wrap items-stretch gap-3 [&>*]:min-w-[min(100%,180px)] [&>*]:flex-[1_1_180px]",
} as const
