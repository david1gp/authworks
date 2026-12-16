import { Icon } from "#ui/static/icon/Icon.jsx"
import { type JSX } from "@solidjs/web"

/** Always-open titled card for a standalone account list page (for example pending invitations). */
export function AccountListCard(props: {
  readonly children: JSX.Element
  readonly description?: string
  readonly icon: string
  readonly title: string
}) {
  return (
    <section
      aria-label={props.title}
      class="min-w-0 overflow-hidden rounded-panel border border-border-subtle bg-background"
    >
      <div class="flex min-w-0 items-center gap-3 border-b border-border-subtle px-3 py-2.5">
        <span class="grid size-10 shrink-0 place-items-center rounded-control bg-accent/10 text-accent">
          <Icon aria-hidden="true" class="size-6" path={props.icon} />
        </span>
        <div class="min-w-0">
          <h3 class="m-0 text-sm font-semibold">{props.title}</h3>
          {props.description === undefined ? null : (
            <p class="m-0 text-xs text-muted-foreground">{props.description}</p>
          )}
        </div>
      </div>
      {props.children}
    </section>
  )
}
