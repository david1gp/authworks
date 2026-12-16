import { Show } from "solid-js"
import { type JSX } from "@solidjs/web"
import { classMerge } from "#ui/utils/classMerge.js"

/**
 * One titled group of settings inside an AuthenticatedSettingsGrid. Fields stack inside the card; `wide`
 * lets a long group span two columns once the grid container has at least three.
 */
export function AuthenticatedSettingsCard(props: {
  readonly children: JSX.Element
  readonly class?: string
  readonly description?: JSX.Element
  readonly title: JSX.Element
  readonly wide?: boolean
}) {
  return (
    <section
      class={classMerge(
        "grid min-w-0 content-start gap-3 rounded-panel border border-border-subtle bg-background p-4 compact:p-3",
        props.wide && "@[80rem]:col-span-2",
        props.class,
      )}
    >
      <div class="grid gap-0.5">
        <h3 class="text-sm font-semibold tracking-tight">{props.title}</h3>
        <Show when={props.description}>
          <p class="m-0 text-xs text-muted-foreground">{props.description}</p>
        </Show>
      </div>
      {props.children}
    </section>
  )
}
