import { For } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"
import type { AuthenticatedField } from "./authenticatedField.js"

export function AuthenticatedFieldList(props: {
  readonly class?: string
  readonly columns?: 2 | 3
  readonly fields: readonly AuthenticatedField[]
}) {
  return (
    <dl
      class={classMerge(
        "@container m-0 grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-x-6 gap-y-3 compact:gap-y-2",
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
