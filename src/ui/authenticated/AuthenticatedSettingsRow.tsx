import { type JSX } from "@solidjs/web"
import { Show } from "solid-js"

/**
 * Settings field for use within an AuthenticatedSettingsList: label above the control with help text under the
 * label. `inline` puts a checkbox-style control before its label and help text instead.
 */
export function AuthenticatedSettingsRow(props: {
  readonly badge?: JSX.Element
  readonly children: JSX.Element
  readonly description?: JSX.Element
  readonly descriptionId?: string
  readonly htmlFor?: string
  readonly inline?: boolean
  readonly label: JSX.Element
}) {
  const heading = (
    <div class="flex flex-wrap items-center gap-2">
      <label for={props.htmlFor} class="text-sm font-medium">
        {props.label}
      </label>
      {props.badge}
    </div>
  )
  const description = (
    <Show when={props.description}>
      <div class="mt-0.5 text-xs text-muted-foreground" id={props.descriptionId}>
        {props.description}
      </div>
    </Show>
  )
  return (
    <Show
      when={props.inline}
      fallback={
        <div class="grid min-w-0 gap-1.5">
          <div class="min-w-0">
            {heading}
            {description}
          </div>
          <div class="min-w-0">{props.children}</div>
        </div>
      }
    >
      <div class="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2.5">
        <div class="pt-0.5">{props.children}</div>
        <div class="min-w-0">
          {heading}
          {description}
        </div>
      </div>
    </Show>
  )
}
