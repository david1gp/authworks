import { type JSX } from "@solidjs/web"
import { classMerge } from "#ui/utils/classMerge.js"
import { authenticatedCardClasses } from "./authenticatedCardClasses.js"

/**
 * Responsive wrapping row of cards or stat tiles: each item is at least 260px (`size="card"`) or 180px
 * (`size="stat"`) wide and grows, so columns are added on wide screens, collapse to one on a phone, and a short
 * last row stretches to the full width instead of leaving empty space.
 */
export function AuthenticatedCardGrid(props: {
  readonly children?: JSX.Element
  readonly class?: string
  readonly label?: string
  readonly size?: "card" | "stat"
}) {
  return (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: label names the grouped card list for existing consumers; markup kept as-is
    <div
      aria-label={props.label}
      class={classMerge(
        props.size === "stat" ? authenticatedCardClasses.statGrid : authenticatedCardClasses.list,
        props.class,
      )}
      role={props.label === undefined ? undefined : "group"}
    >
      {props.children}
    </div>
  )
}
