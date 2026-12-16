import { AuthenticatedCopyButton } from "../../../ui/authenticated/AuthenticatedCopyButton.js"
import { authenticatedCopyableIdStateCreate } from "../../../ui/authenticated/authenticatedCopyableIdStateCreate.js"

/**
 * Shortened monospace identifier whose copy button only appears on hover or keyboard focus, so a detail
 * page does not carry a copy icon next to every value. The full value stays in the title.
 */
export function DirectoryHoverCopyId(props: { readonly label: string; readonly value: string }) {
  const state = authenticatedCopyableIdStateCreate(() => props.value)
  return (
    <span class="group inline-flex min-w-0 max-w-full items-center gap-1">
      <span class="truncate font-mono text-sm text-foreground/75" title={props.value}>
        {state.text()}
      </span>
      <AuthenticatedCopyButton
        class="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
        label={props.label}
        value={props.value}
      />
    </span>
  )
}
