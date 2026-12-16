import { For } from "solid-js"
import { AuthenticatedSkeleton } from "../../../ui/authenticated/AuthenticatedSkeleton.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"

/** Placeholder rows inside the table frame while a directory list loads. */
export function DirectoryTableSkeleton(props: { readonly rows: number }) {
  return (
    <div aria-hidden="true" class={`${authenticatedTableClasses.frame} grid`}>
      <For each={Array.from({ length: props.rows }, (_, index) => index)}>
        {(index) => (
          <div class="flex items-center gap-4 border-b border-line-subtle px-3 py-2.5 last:border-0">
            <AuthenticatedSkeleton class="size-6 shrink-0 rounded-full" index={index} />
            <AuthenticatedSkeleton class="h-4 w-1/5" index={index} />
            <AuthenticatedSkeleton class="h-4 w-1/4" index={index} />
            <AuthenticatedSkeleton class="hidden h-4 w-1/6 md:block" index={index} />
          </div>
        )}
      </For>
    </div>
  )
}
