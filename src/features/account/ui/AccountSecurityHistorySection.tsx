import { mdiChevronDown } from "@adaptive-ds/mdi/mdiChevronDown.js"
import { mdiFormatListBulleted } from "@adaptive-ds/mdi/mdiFormatListBulleted.js"
import { mdiHistory } from "@adaptive-ds/mdi/mdiHistory.js"
import { For, Show } from "solid-js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { authenticatedIsoDateTimeGet } from "../../../ui/authenticated/authenticatedIsoDateTimeGet.js"
import { localeDateFormat } from "../../../ui/i18n/model/localeDateFormat.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { sessionDeviceLocationGet } from "../../sessions/ui/sessionDeviceLocationGet.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountRow } from "./AccountRow.js"
import { AccountSecurityHistoryPreview } from "./AccountSecurityHistoryPreview.js"
import { accountSecurityHistoryMessageKeyGet } from "./accountSecurityHistoryMessageKeyGet.js"
import { accountSecurityHistorySectionStateCreate } from "./accountSecurityHistorySectionStateCreate.js"
import type { AccountSecurityViewState } from "./accountSecurityViewState.js"

/** Recent security activity as a dense full-width event log: event, category, network and time per row. */
export function AccountSecurityHistorySection(props: { readonly state: AccountSecurityViewState }) {
  const state = accountSecurityHistorySectionStateCreate(() => props.state.securityHistory())
  return (
    <AccountPanel
      description={messageTranslate("account.securityHistory.description")}
      facts={
        props.state.securityHistory().length === 0 ? [messageTranslate("account.securityHistory.empty")] : undefined
      }
      icon={mdiHistory}
      manageIcon={mdiFormatListBulleted}
      manageLabel={messageTranslate("account.tile.viewAll")}
      preview={
        <Show when={props.state.securityHistory().length > 0}>
          <AccountSecurityHistoryPreview items={props.state.securityHistory().slice(0, 3)} />
        </Show>
      }
      title={messageTranslate("shell.nav.securityHistory")}
    >
      <Show
        when={props.state.securityHistory().length > 0}
        fallback={
          <p class="m-0 px-3 py-3 text-sm text-muted-foreground">{messageTranslate("account.securityHistory.empty")}</p>
        }
      >
        <ul class="m-0 mt-1 list-none divide-y divide-border-subtle p-0" data-security-history-list>
          <For each={props.state.securityHistory()}>
            {(item) => {
              const deviceNetwork = () => {
                const location = sessionDeviceLocationGet(item)
                const ip = item.ipAddress?.trim()
                if (location !== null && ip !== undefined && ip.length > 0) return `${location} · ${ip}`
                if (location !== null) return location
                return ip !== undefined && ip.length > 0 ? ip : null
              }
              return (
                <AccountRow
                  actions={
                    <time
                      class="text-xs tabular-nums text-muted-foreground"
                      datetime={authenticatedIsoDateTimeGet(item.occurredAt)}
                    >
                      {localeDateFormat(item.occurredAt, { dateStyle: "medium", timeStyle: "short" })}
                    </time>
                  }
                  badges={
                    <AuthenticatedStatus
                      label={messageTranslate(accountSecurityHistoryMessageKeyGet(item).category)}
                      tone="neutral"
                    />
                  }
                  class="min-h-10"
                  subtitle={deviceNetwork() === null ? undefined : <span class="tabular-nums">{deviceNetwork()}</span>}
                  title={messageTranslate(accountSecurityHistoryMessageKeyGet(item).display)}
                />
              )
            }}
          </For>
        </ul>
        <Show when={props.state.securityHistoryNextPageToken()}>
          <div class="border-t border-border-subtle px-3 py-2">
            <AuthenticatedButton
              disabled={props.state.pendingId() === "security-history:next"}
              icon={mdiChevronDown}
              onClick={props.state.securityHistoryLoadMore}
              variant="outline"
            >
              {messageTranslate("account.securityHistory.loadMore")}
            </AuthenticatedButton>
          </div>
        </Show>
      </Show>
    </AccountPanel>
  )
}
