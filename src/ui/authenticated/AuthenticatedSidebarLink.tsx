import { Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import { authenticatedSidebarLinkClass } from "./authenticatedSidebarLinkClass.js"

/**
 * Sidebar row with icon and label. Rail mode (`collapsed`) keeps only the icon plus `title` and
 * `aria-label` so the destination stays named.
 */
export function AuthenticatedSidebarLink(props: {
  readonly collapsed?: boolean
  readonly current?: boolean
  readonly href: string
  readonly icon: string
  readonly label: string
  readonly onNavigate?: () => void
}) {
  return (
    <a
      aria-current={props.current ? "page" : undefined}
      aria-label={props.collapsed ? props.label : undefined}
      class={classMerge(authenticatedSidebarLinkClass, props.collapsed && "justify-center px-0")}
      href={props.href}
      onClick={() => props.onNavigate?.()}
      title={props.collapsed ? props.label : undefined}
    >
      <Icon aria-hidden="true" class="size-4 shrink-0 text-muted-foreground" path={props.icon} />
      <Show when={!props.collapsed}>
        <span class="min-w-0 truncate">{props.label}</span>
      </Show>
    </a>
  )
}
