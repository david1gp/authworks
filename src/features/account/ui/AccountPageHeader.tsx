import { Show } from "solid-js"
import { type JSX } from "@solidjs/web"

/**
 * Compact page header of the standalone account pages (no sidebar shell around them): title and user on
 * the left, language/theme/sign-out on the right. It follows the shared page-header style (`min-h-11`,
 * bottom border, bleeding to the content edges) but wraps the actions below the title on a phone and only
 * sticks from `sm`, so a narrow screen never squeezes the title or loses height to a docked header.
 */
export function AccountPageHeader(props: {
  readonly actions?: JSX.Element
  readonly meta?: string
  readonly title: string
}) {
  return (
    <header class="authenticated-page-bleed z-10 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b bg-background py-1.5 sm:sticky sm:top-0">
      <div class="flex min-w-24 flex-1 items-baseline gap-x-3">
        <h1 class="m-0 min-w-0 truncate text-sm font-semibold lg:text-base">{props.title}</h1>
        <Show when={props.meta}>
          {(meta) => <span class="min-w-0 truncate text-xs text-muted-foreground">{meta()}</span>}
        </Show>
      </div>
      <Show when={props.actions}>{(actions) => <div class="ms-auto shrink-0">{actions()}</div>}</Show>
    </header>
  )
}
