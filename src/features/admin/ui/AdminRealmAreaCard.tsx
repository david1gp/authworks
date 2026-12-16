import { Icon } from "#ui/static/icon/Icon.jsx"

/** One realm settings area as a compact link card: icon, title, one-line purpose. */
export function AdminRealmAreaCard(props: {
  readonly description: string
  readonly href: string
  readonly icon: string
  readonly title: string
}) {
  return (
    <a
      class="group flex min-w-0 items-start gap-3 rounded-panel border border-border-subtle bg-background p-3 text-foreground no-underline transition-colors hover:border-line-strong hover:bg-hover focus-visible:border-accent"
      href={props.href}
    >
      <span class="grid size-8 shrink-0 place-items-center rounded-control bg-accent-soft text-accent">
        <Icon aria-hidden="true" class="size-4" path={props.icon} />
      </span>
      <span class="grid min-w-0 gap-0.5">
        <span class="truncate text-sm font-semibold">{props.title}</span>
        <span class="line-clamp-2 text-xs text-muted-foreground">{props.description}</span>
      </span>
    </a>
  )
}
