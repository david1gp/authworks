import { Show } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"
import { type JSX } from "@solidjs/web"

/**
 * Compact KPI tile: label, prominent value, optional hint, and an optional link target that
 * wraps the tile without nesting interactive children. Lay tiles out with `AuthenticatedCardGrid size="stat"`.
 */
export function AuthenticatedStatTile(props: {
  readonly class?: string
  readonly hint?: string
  readonly href?: string
  readonly label: string
  readonly value: JSX.Element
}) {
  const body = (
    <>
      <p class="m-0 truncate text-xs text-muted-foreground">{props.label}</p>
      <p class="m-0 mt-1 truncate text-xl font-semibold tabular-nums">{props.value}</p>
      <Show when={props.hint}>
        {(hint) => <p class="m-0 mt-0.5 line-clamp-2 text-xs text-muted-foreground">{hint()}</p>}
      </Show>
    </>
  )
  return (
    <Show
      when={props.href}
      fallback={
        <div class={classMerge("min-w-0 rounded-panel border border-line bg-background p-3", props.class)}>{body}</div>
      }
    >
      {(href) => (
        <a
          aria-label={props.label}
          class={classMerge(
            "block min-w-0 rounded-panel border border-line bg-background p-3 transition-colors hover:border-line-strong hover:bg-surface",
            props.class,
          )}
          href={href()}
        >
          {body}
        </a>
      )}
    </Show>
  )
}
