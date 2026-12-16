import { Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import { type JSX } from "@solidjs/web"

/** Label-above form field for the compact multi-column configuration forms. */
export function OrganizationConfigurationField(props: {
  readonly children: JSX.Element
  readonly class?: string
  readonly for: string
  readonly hint?: string
  readonly label: string
}) {
  return (
    <div class={classMerge("grid min-w-0 content-start gap-1", props.class)}>
      <Label class="whitespace-normal text-sm font-medium" for={props.for}>
        {props.label}
      </Label>
      {props.children}
      <Show when={props.hint}>{(hint) => <p class="m-0 text-xs text-muted-foreground">{hint()}</p>}</Show>
    </div>
  )
}
