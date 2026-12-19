import { For, Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import type { AuthenticatedTabItem } from "./authenticatedTabItem.js"
import { authenticatedTabsStateCreate } from "./authenticatedTabsStateCreate.js"

/**
 * Underline section navigation whose selection follows the `active` value; every item is a
 * router link to its own URL. The active tab carries a 2px accent underline. Horizontal scroll on narrow
 * viewports. Links keep native link keyboard behavior; the current link is exposed with `aria-current="page"`.
 */
export function AuthenticatedTabs(props: {
  readonly active: string
  readonly class?: string
  readonly items: readonly AuthenticatedTabItem[]
  readonly label: string
}) {
  const state = authenticatedTabsStateCreate(() => props.active)
  return (
    <nav
      ref={state.navSet}
      aria-label={props.label}
      class={classMerge(
        "flex justify-start gap-1 overflow-x-auto border-b [scrollbar-width:thin] max-sm:[mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)]",
        props.class,
      )}
    >
      <For each={props.items}>
        {(item) => (
          <a
            aria-current={item.value === props.active ? "page" : undefined}
            class={classMerge(
              "-mb-px flex h-9 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm whitespace-nowrap transition-colors",
              item.value === props.active
                ? "border-accent font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
            href={item.href}
          >
            <Show when={item.icon}>{(icon) => <Icon aria-hidden="true" class="size-4" path={icon()} />}</Show>
            <span>{item.label}</span>
            <Show when={item.count !== undefined}>
              {(count) => (
                <span class="rounded-sm bg-hover px-1.5 text-xs tabular-nums text-muted-foreground">{count()}</span>
              )}
            </Show>
          </a>
        )}
      </For>
    </nav>
  )
}
