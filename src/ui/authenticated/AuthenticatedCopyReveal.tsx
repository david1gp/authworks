import { type JSX } from "@solidjs/web"
import { classMerge } from "#ui/utils/classMerge.js"

/**
 * Hides the copy buttons inside it until the wrapper is hovered or holds keyboard focus, so a list of identifiers
 * is not a column of icons. Devices without hover keep the buttons visible and the buttons stay focusable.
 */
export function AuthenticatedCopyReveal(props: { readonly children: JSX.Element; readonly class?: string }) {
  return (
    <span
      class={classMerge(
        "inline-flex min-w-0 max-w-full items-center",
        "[@media(hover:hover)]:[&_button]:opacity-0 [@media(hover:hover)]:[&_button]:transition-opacity",
        "[@media(hover:hover)]:hover:[&_button]:opacity-100 [@media(hover:hover)]:focus-within:[&_button]:opacity-100",
        props.class,
      )}
    >
      {props.children}
    </span>
  )
}
