import { Icon } from "#ui/static/icon/Icon.jsx"

/** A navigable overview card. */
export function AuthenticatedLinkCard(props: {
  readonly description: string
  readonly href: string
  readonly icon: string
  readonly title: string
}) {
  return (
    <a
      class="flex min-w-0 items-start gap-3 rounded-panel border bg-background p-4 text-foreground no-underline hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent"
      href={props.href}
    >
      <Icon aria-hidden="true" class="size-5 shrink-0 text-muted-foreground" path={props.icon} />
      <span class="min-w-0">
        <span class="block font-semibold">{props.title}</span>
        <span class="mt-1 block text-sm text-muted-foreground">{props.description}</span>
      </span>
    </a>
  )
}
