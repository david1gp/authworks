import { mdiAlertCircleOutline } from "@adaptive-ds/mdi/mdiAlertCircleOutline.js"
import { mdiCheckCircleOutline } from "@adaptive-ds/mdi/mdiCheckCircleOutline.js"
import { mdiChevronRight } from "@adaptive-ds/mdi/mdiChevronRight.js"
import { mdiFormatListBulleted } from "@adaptive-ds/mdi/mdiFormatListBulleted.js"
import { mdiShieldKeyOutline } from "@adaptive-ds/mdi/mdiShieldKeyOutline.js"
import { createUniqueId, For, Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { accountSecurityProgressStateCreate } from "./accountSecurityProgressStateCreate.js"

/**
 * Bounded multi-factor block of the profile card: heading, a full-width progress bar, the configured count
 * and a labelled button that reveals the per-method list. Each method row links to the matching security tile.
 */
export function AccountSecurityProgress(props: {
  readonly state: ReturnType<typeof accountSecurityProgressStateCreate>
}) {
  const open = createSignalObject(false)
  const listId = createUniqueId()
  return (
    <div class="grid min-w-0 gap-2" data-account-security-progress>
      <h2 class="m-0 flex min-w-0 items-center gap-1.5 text-sm font-semibold">
        <Icon aria-hidden="true" class="size-5 shrink-0 text-accent" path={mdiShieldKeyOutline} />
        <span class="truncate">{messageTranslate("account.security.recoveryMfa")}</span>
      </h2>
      <div
        aria-label={props.state.accessibleLabel()}
        aria-valuemax={6}
        aria-valuemin={0}
        aria-valuenow={props.state.configuredCount()}
        class="h-1.5 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
      >
        <div
          aria-hidden="true"
          class="h-full rounded-full bg-accent transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: props.state.width() }}
        />
      </div>
      <div class="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <span class="text-sm tabular-nums text-muted-foreground">{props.state.text()}</span>
        <AuthenticatedButton
          aria-controls={listId}
          aria-expanded={open.get() ? "true" : "false"}
          icon={mdiFormatListBulleted}
          onClick={() => open.set(!open.get())}
          size="sm"
          variant="outline"
        >
          {messageTranslate(open.get() ? "account.security.methodsHide" : "account.security.methodsShow")}
        </AuthenticatedButton>
      </div>
      <Show when={open.get()}>
        <ul class="m-0 grid min-w-0 list-none p-0" id={listId}>
          <For each={props.state.items()}>
            {(item) => (
              <li class="min-w-0">
                <a
                  class="flex min-w-0 items-center gap-2 rounded-control px-2 py-1.5 text-sm transition-colors hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  href={item.href}
                  title={item.detail}
                >
                  <Icon
                    aria-hidden="true"
                    class={item.configured ? "size-4 shrink-0 text-success" : "size-4 shrink-0 text-warning"}
                    path={item.configured ? mdiCheckCircleOutline : mdiAlertCircleOutline}
                  />
                  <span class="inline-flex min-w-0 flex-1 items-baseline gap-1 truncate">
                    <span class="shrink-0 font-medium text-foreground">{item.label}</span>
                    <span class="min-w-0 flex-1 truncate text-muted-foreground">{item.detail}</span>
                  </span>
                  <span class="sr-only">
                    {messageTranslate(item.configured ? "account.status.configured" : "account.status.notConfigured")}
                  </span>
                  <Icon aria-hidden="true" class="size-3.5 shrink-0 text-muted-foreground" path={mdiChevronRight} />
                </a>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </div>
  )
}
