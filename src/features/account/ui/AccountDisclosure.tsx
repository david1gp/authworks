import { classMerge } from "#ui/utils/classMerge.js"
import { type JSX } from "@solidjs/web"

/** Compact native disclosure for secondary detail (for example a project's permission list). */
export function AccountDisclosure(props: {
  readonly children: JSX.Element
  readonly class?: string
  readonly open?: boolean
  readonly summary: string
}) {
  return (
    <details
      class={classMerge("group min-w-0 rounded-control border border-border-subtle", props.class)}
      open={props.open}
    >
      <summary class="cursor-pointer rounded-control px-2 py-1 text-xs font-medium hover:bg-hover focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none">
        {props.summary}
      </summary>
      <div class="min-w-0 border-t border-border-subtle px-2 py-1.5">{props.children}</div>
    </details>
  )
}
