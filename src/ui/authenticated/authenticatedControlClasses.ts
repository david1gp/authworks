const field =
  "h-9 compact:h-8 w-full rounded-control border border-line-strong bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent disabled:opacity-50 dark:bg-surface"

export const authenticatedControlClasses = {
  input: field,
  select: field,
  textarea:
    "min-h-24 w-full rounded-control border border-line-strong bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent disabled:opacity-50 dark:bg-surface",
  checkbox: "size-4 accent-[var(--accent)] disabled:opacity-50",
} as const
