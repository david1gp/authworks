import { Show } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"
import { AuthenticatedCopyButton } from "../authenticated/AuthenticatedCopyButton.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"
import type { ProductionErrorDetailValue } from "./productionErrorDetailValueSchema.js"

/** Message, error code and copyable request id for a failed request. Shared by panels and inline notices. */
export function ProductionErrorDetail(props: { readonly class?: string; readonly detail: ProductionErrorDetailValue }) {
  return (
    <div class={classMerge("grid justify-items-center gap-2 text-sm", props.class)} data-error-code={props.detail.code}>
      <p class="max-w-md text-muted-foreground">{props.detail.message}</p>
      <Show when={props.detail.code !== undefined || props.detail.requestId !== undefined}>
        <dl class="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-xs text-muted-foreground">
          <Show when={props.detail.code !== undefined}>
            <div class="flex items-center gap-1.5">
              <dt>{messageTranslate("shell.error.code")}</dt>
              <dd class="select-all">{props.detail.code}</dd>
            </div>
          </Show>
          <Show when={props.detail.requestId !== undefined}>
            <div class="flex items-center gap-1">
              <dt>{messageTranslate("shell.error.requestId")}</dt>
              <dd class="select-all break-all" data-request-id={props.detail.requestId}>
                {props.detail.requestId}
              </dd>
              <AuthenticatedCopyButton
                label={messageTranslate("shell.error.requestId")}
                value={props.detail.requestId ?? ""}
              />
            </div>
          </Show>
        </dl>
      </Show>
    </div>
  )
}
