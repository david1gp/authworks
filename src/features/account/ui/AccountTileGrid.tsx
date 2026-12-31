import { type JSX } from "@solidjs/web"
import { classMerge } from "#ui/utils/classMerge.js"

export function AccountTileGrid(props: {
  readonly children: JSX.Element
  readonly class?: string
  readonly layout?: "five" | "halves" | "thirds"
  readonly securityGrid?: boolean
}) {
  return (
    <div
      data-account-security-grid={props.securityGrid ? "" : undefined}
      class={classMerge(
        "grid min-w-0 items-stretch gap-3 [--account-tile-span:2] [grid-auto-flow:row_dense] md:grid-cols-2 md:max-xl:[&>:last-child:nth-child(odd)]:[--account-tile-span-md:2] xl:grid-cols-6 [&>*]:min-w-0",
        props.layout === "halves" && "xl:[--account-tile-span:3]",
        props.layout === "five" && "xl:[&>:nth-child(n+4)]:[--account-tile-span:3]",
        props.class,
      )}
    >
      {props.children}
    </div>
  )
}
