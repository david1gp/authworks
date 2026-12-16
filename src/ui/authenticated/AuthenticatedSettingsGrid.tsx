import { type JSX } from "@solidjs/web"
import { classMerge } from "#ui/utils/classMerge.js"

/**
 * Responsive grid of settings cards: one column on phones, two on laptop widths and three or more on wide
 * screens. The grid is a container so cards can span two columns only when the container actually has room
 * (see AuthenticatedSettingsCard `wide`).
 */
export function AuthenticatedSettingsGrid(props: { readonly children: JSX.Element; readonly class?: string }) {
  return (
    <div
      class={classMerge(
        "@container grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,26rem),1fr))] gap-3 [&>*]:min-w-0",
        props.class,
      )}
    >
      {props.children}
    </div>
  )
}
