import { type JSX } from "@solidjs/web"
import { classMerge } from "#ui/utils/classMerge.js"

/** Sticky form footer holding the submit action (and any inline status) so Save stays reachable on long forms. */
export function AuthenticatedFormFooter(props: { readonly children: JSX.Element; readonly class?: string }) {
  return (
    <div
      class={classMerge(
        "sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 rounded-panel border border-border-subtle bg-background px-4 py-2 shadow-panel",
        props.class,
      )}
    >
      {props.children}
    </div>
  )
}
