/**
 * Class strings of the sidebar popovers (scope selector and user menu) shared by the production and demo
 * shells. Rows follow the suite sidebar spec: `h-8` rows, `rounded`, `hover:bg-hover`.
 */
export const authenticatedNavigationClasses = {
  /** Language and theme controls stacked inside the user popover menu. */
  identityMenuPreferences: "grid justify-items-start gap-2 px-2 py-1",
  /** Section caption inside the user popover menu. */
  identityMenuCaption: "text-xs font-semibold text-muted-foreground",
  identityName: "min-w-0 flex-1 truncate text-start text-sm text-foreground",
  /** Identity trigger opening the account/theme/sign-out popover. */
  identityTrigger:
    "flex h-9 w-full min-w-0 items-center gap-2 rounded-sm px-2 text-sm transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 data-expanded:bg-hover",
  identityMenu:
    "z-50 flex w-[220px] max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-sm border bg-background text-sm text-foreground shadow-overlay data-open:animate-in data-open:fade-in-50% data-closed:animate-out data-closed:fade-out-50%",
  identityMenuHeader: "m-0 truncate border-b px-3 py-2 text-sm font-semibold text-foreground",
  identityMenuOption:
    "flex h-8 w-full min-w-0 items-center gap-2 rounded-sm px-2 text-start text-sm text-foreground transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-none",
  /** Wrapper for the scope selector heading the rail. */
  organizationSwitcher: "min-w-0 flex-1",
  /** Compact scope card: initials tile plus name. */
  organizationCard: "flex h-8 w-full min-w-0 items-center gap-2 rounded-sm px-1.5 text-sm font-medium",
  /** Interactive variant of the card when more than one scope is available. */
  organizationTrigger:
    "transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-progress disabled:opacity-70 data-expanded:bg-hover",
  organizationTile:
    "grid size-6 shrink-0 place-items-center overflow-hidden rounded-sm text-xs font-semibold ring-1 ring-line-subtle ring-inset",
  organizationName: "min-w-0 flex-1 truncate text-start text-sm font-medium text-foreground",
  organizationMenu:
    "z-50 flex w-[220px] max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-sm border bg-background text-sm text-foreground shadow-overlay data-open:animate-in data-open:fade-in-50% data-closed:animate-out data-closed:fade-out-50%",
  organizationSearch: "flex items-center gap-2 border-b px-3 py-2",
  organizationOption:
    "flex h-8 w-full min-w-0 items-center gap-2 rounded-sm px-2 text-start text-sm text-foreground transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-none aria-selected:font-medium",
  organizationOptionTile:
    "grid size-5 shrink-0 place-items-center overflow-hidden rounded-sm text-xs font-semibold ring-1 ring-line-subtle ring-inset",
} as const
