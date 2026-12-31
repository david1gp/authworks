export const authenticatedTableClasses = {
  action: "w-0 whitespace-nowrap py-1 ps-2 pe-3 text-end",
  cell: "px-3 py-2 align-middle compact:py-1.5 compact:whitespace-nowrap",
  frame: "overflow-x-auto rounded-panel border border-line bg-background",
  head: "h-9 compact:h-8 whitespace-nowrap px-3 text-start text-xs font-medium text-muted-foreground",
  header: "bg-surface [&_tr]:border-line",
  identifier:
    "max-w-[22ch] truncate px-3 py-2 compact:py-1.5 compact:text-xs align-middle font-mono text-sm text-muted-foreground",
  row: "border-line-subtle hover:bg-surface-hover/60",
  table: "text-sm compact:tabular-nums",
  tableWide: "hidden text-sm compact:tabular-nums md:table",
} as const
