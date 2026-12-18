import { mdiDevices } from "@adaptive-ds/mdi/mdiDevices.js"
import { mdiLogout } from "@adaptive-ds/mdi/mdiLogout.js"
import { mdiMonitorCellphone } from "@adaptive-ds/mdi/mdiMonitorCellphone.js"
import { For, Show } from "solid-js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { localeDateFormat } from "../../../ui/i18n/model/localeDateFormat.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { sessionDeviceLabelGet } from "../../sessions/ui/sessionDeviceLabelGet.js"
import { sessionDeviceLocationGet } from "../../sessions/ui/sessionDeviceLocationGet.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountRoleList } from "./AccountRoleList.js"
import { AccountRow } from "./AccountRow.js"
import type { AccountSecurityViewState } from "./accountSecurityViewState.js"
import { accountSessionsSectionStateCreate } from "./accountSessionsSectionStateCreate.js"

/** Active sessions as dense rows; a non-current session is revoked with a trailing icon button + confirmation. */
export function AccountSessionsSection(props: { readonly state: AccountSecurityViewState }) {
  const state = accountSessionsSectionStateCreate(() => props.state.sessions())
  return (
    <AccountPanel
      description={messageTranslate("account.sessions.description")}
      facts={state.summaryFacts()}
      icon={mdiDevices}
      manageLabel={messageTranslate("account.tile.manage")}
      title={messageTranslate("shell.nav.sessionsDevices")}
    >
      <Show
        when={props.state.sessions().length > 0}
        fallback={
          <p class="m-0 px-3 py-3 text-sm text-muted-foreground">{messageTranslate("account.sessions.empty")}</p>
        }
      >
        <ul
          aria-label={messageTranslate("shell.nav.sessionsDevices")}
          class="m-0 mt-1 list-none divide-y divide-border-subtle p-0"
        >
          <For each={props.state.sessions()}>
            {(session) => {
              const deviceLocation = () => sessionDeviceLocationGet(session.device)
              const deviceNetwork = () => {
                const location = deviceLocation()
                const ip = session.device.ipAddress?.trim()
                if (location && ip) return `${location} · ${ip}`
                return location ?? (ip && ip.length > 0 ? ip : null)
              }
              const subtitle = () => {
                const lastUsed = messageTranslate("account.sessions.lastUsed", {
                  date: localeDateFormat(session.lastUsedAt, { dateStyle: "medium", timeStyle: "short" }),
                })
                const network = deviceNetwork()
                return network === null ? lastUsed : `${network} · ${lastUsed}`
              }
              return (
                <AccountRow
                  actions={
                    <Show when={!session.current}>
                      <AuthenticatedIconButton
                        disabled={props.state.pendingId() !== undefined}
                        icon={mdiLogout}
                        label={messageTranslate("account.sessions.revoke")}
                        onClick={() => void props.state.sessionRevoke(session.id)}
                        tone="danger"
                      />
                    </Show>
                  }
                  badges={
                    <>
                      <Show when={session.current}>
                        <AuthenticatedStatus label={messageTranslate("account.sessions.current")} tone="success" />
                      </Show>
                      <AccountRoleList values={[session.authenticationMethod]} />
                    </>
                  }
                  icon={mdiMonitorCellphone}
                  subtitle={<span class="tabular-nums">{subtitle()}</span>}
                  title={sessionDeviceLabelGet(session.device)}
                />
              )
            }}
          </For>
        </ul>
      </Show>
    </AccountPanel>
  )
}
