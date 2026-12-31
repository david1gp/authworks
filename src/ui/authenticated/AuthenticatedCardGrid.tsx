import { type JSX } from "@solidjs/web"
import { classMerge } from "#ui/utils/classMerge.js"
import { authenticatedCardClasses } from "./authenticatedCardClasses.js"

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
