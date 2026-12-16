/**
 * Dense table classes for the vendored table primitives, which default to a roomy 48px header and 16px cell
 * padding. Applied per part they yield a 32px header and compact rows without editing `ui/`. Tables are
 * full width inside a hairline frame (`frame`); the header row is a flat surface band.
 */
export const authenticatedTableClasses = {
  /** Right-aligned trailing action cell. */
  action: "w-0 whitespace-nowrap py-1 ps-2 pe-3 text-end",
  cell: "px-3 py-2 align-middle compact:py-1.5 compact:whitespace-nowrap",
  /** Hairline frame around a table (clips the rounded corners; the table scrolls inside `overflow-x-auto`). */
  frame: "overflow-x-auto rounded-panel border border-line bg-background",
  head: "h-9 compact:h-8 whitespace-nowrap px-3 text-start text-xs font-medium text-muted-foreground",
  header: "bg-surface [&_tr]:border-line",
  /** Monospace, truncating cell for identifiers and other long technical values. */
  identifier:
    "max-w-[22ch] truncate px-3 py-2 compact:py-1.5 compact:text-xs align-middle font-mono text-sm text-muted-foreground",
  row: "border-line-subtle hover:bg-surface-hover/60",
  table: "text-sm compact:tabular-nums",
  /**
   * Table half of a responsive pair: hidden below `md`, where `AuthenticatedRecordList` renders the
   * same records stacked so no column or action is clipped on a phone.
   */
  tableWide: "hidden text-sm compact:tabular-nums md:table",
} as const
