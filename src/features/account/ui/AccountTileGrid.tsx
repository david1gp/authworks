import { type JSX } from "@solidjs/web"
import { classMerge } from "#ui/utils/classMerge.js"

/**
 * Tile grid of one account section: one column on a phone, two from `md`, a six-track grid from `xl`.
 * Tiles are `AccountPanel`s whose root uses `display: contents`, so an opened tile's management area
 * becomes a full-width grid item that `dense` flow places directly under the row of its tile. Tile spans
 * come from `--account-tile-span` (xl) and `--account-tile-span-md`, set per layout below.
 *
 * - `thirds`: three tiles per row (the default).
 * - `halves`: two tiles per row.
 * - `five`: five tiles as 3 + 2, so no cell stays empty.
 */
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
