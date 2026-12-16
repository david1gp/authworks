import { classMerge } from "#ui/utils/classMerge.js"
import { authenticatedCardClasses } from "./authenticatedCardClasses.js"
import { type JSX } from "@solidjs/web"

/**
 * Responsive grid for cards or stat tiles: `auto-fill` columns of at least 260px (`size="card"`) or 180px
 * (`size="stat"`) that add columns on wide screens and collapse to one on a phone.
 */
export function AuthenticatedCardGrid(props: {
  readonly children?: JSX.Element
  readonly class?: string
  readonly label?: string
  readonly size?: "card" | "stat"
}) {
  return (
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
