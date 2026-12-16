import { mdiChevronDown } from "@adaptive-ds/mdi/mdiChevronDown.js"
import { Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { authenticatedControlClasses } from "../../../ui/authenticated/authenticatedControlClasses.js"
import { type JSX } from "@solidjs/web"

/** Label-above native select used by the impersonation start form; options are passed as children. */
export function ImpersonationAdminSelectField(props: {
  readonly children: JSX.Element
  readonly hint?: string
  readonly id: string
  readonly label: string
  readonly onChange: (value: string) => void
  readonly value: string
}) {
  return (
    <div class="grid min-w-0 content-start gap-1">
      <Label class="text-sm font-medium" for={props.id}>
        {props.label}
      </Label>
      <div class="relative w-full min-w-0">
        <select
          class={`${authenticatedControlClasses.select} appearance-none pe-9`}
          id={props.id}
          onChange={(event) => props.onChange(event.currentTarget.value)}
          value={props.value}
        >
          {props.children}
        </select>
        <Icon
          class="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          path={mdiChevronDown}
        />
      </div>
      <Show when={props.hint}>{(hint) => <p class="m-0 text-xs text-muted-foreground">{hint()}</p>}</Show>
    </div>
  )
}
