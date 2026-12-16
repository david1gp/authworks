import { For } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"
import type { AuthenticatedField } from "./authenticatedField.js"

/**
 * Definition-list facts grid for record detail: `auto-fill` columns of at least 12rem with a small label above
 * each value. `wide` fields span two columns (the whole row when only one fits) and wrap; identifiers stay single-line monospace with
 * truncation, so a long value never overflows its cell.
 */
export function AuthenticatedFieldList(props: {
  readonly class?: string
  /** Kept for existing callers; the grid now derives its column count from the available width. */
  readonly columns?: 2 | 3
  readonly fields: readonly AuthenticatedField[]
}) {
  return (
    <dl
      class={classMerge(
        "@container m-0 grid grid-cols-[repeat(auto-fill,minmax(min(100%,12rem),1fr))] gap-x-6 gap-y-3 compact:gap-y-2",
        props.class,
      )}
    >
      <For each={props.fields}>
        {(field) => (
          <div class={classMerge("min-w-0", field.wide && "col-span-full @[26rem]:col-span-2")}>
            <dt class="text-xs font-medium text-muted-foreground">{field.label}</dt>
            <dd
              class={classMerge(
                "m-0 mt-0.5 min-w-0 text-sm",
                field.identifier ? "truncate font-mono text-sm text-foreground/75" : "font-medium break-words",
              )}
              title={field.identifier && typeof field.value === "string" ? field.value : undefined}
            >
              {field.value}
            </dd>
          </div>
        )}
      </For>
    </dl>
  )
}
