import { Show } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"
import { AuthenticatedCopyButton } from "../../../ui/authenticated/AuthenticatedCopyButton.js"
import { type JSX } from "@solidjs/web"

/**
 * A truncating table value whose copy button only appears while the row (`group/row`) is hovered or
 * holds focus. The button stays in the tab order, so keyboard users reach it.
 */
export function DirectoryCopyValue(props: {
  readonly adornment?: JSX.Element
  readonly class?: string
  readonly copyLabel: string
  readonly value: string | undefined
}) {
  return (
    <Show when={props.value}>
      {(value) => (
        <span class="relative z-10 inline-flex max-w-full min-w-0 items-center gap-1">
          <span class={classMerge("min-w-0 truncate", props.class)} title={value()}>
            {value()}
          </span>
          {props.adornment}
          <AuthenticatedCopyButton
            class="opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100"
            label={props.copyLabel}
            value={value()}
          />
        </span>
      )}
    </Show>
  )
}
