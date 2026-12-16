import { Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import { type JSX } from "@solidjs/web"

/**
 * One dense list row inside an `AccountPanel`: optional leading icon, a title with inline badges, a muted
 * single-line subtitle, and row actions (icon buttons) aligned to the row end.
 */
export function AccountRow(props: {
  readonly actions?: JSX.Element
  readonly badges?: JSX.Element
  readonly children?: JSX.Element
  readonly class?: string
  readonly icon?: string
  readonly mono?: boolean
  readonly subtitle?: JSX.Element
  readonly title: JSX.Element
}) {
  return (
    <li class={classMerge("flex min-h-11 min-w-0 items-center gap-3 px-3 py-1.5 hover:bg-hover/60", props.class)}>
      <Show when={props.icon}>
        {(icon) => <Icon aria-hidden="true" class="size-4 shrink-0 text-muted-foreground" path={icon()} />}
      </Show>
      <div class="min-w-0 flex-1">
        <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <span class={classMerge("min-w-0 truncate text-sm font-medium", props.mono && "font-mono")}>
            {props.title}
          </span>
          {props.badges}
        </div>
        <Show when={props.subtitle}>
          {(subtitle) => <div class="min-w-0 break-words text-xs text-muted-foreground">{subtitle()}</div>}
        </Show>
        {props.children}
      </div>
      <Show when={props.actions}>
        {(actions) => <div class="flex shrink-0 items-center gap-0.5">{actions()}</div>}
      </Show>
    </li>
  )
}
