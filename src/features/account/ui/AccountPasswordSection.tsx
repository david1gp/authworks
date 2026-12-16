import { mdiLockReset } from "@adaptive-ds/mdi/mdiLockReset.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountRow } from "./AccountRow.js"
import { accountPasswordSectionStateCreate } from "./accountPasswordSectionStateCreate.js"
import type { AccountSecurityViewState } from "./accountSecurityViewState.js"
import { type JSX } from "@solidjs/web"

export function AccountPasswordSection(props: {
  readonly action?: JSX.Element
  readonly state: AccountSecurityViewState
}) {
  const state = accountPasswordSectionStateCreate(() => props.state)
  return (
    <AccountPanel
      class="h-full"
      description={messageTranslate("account.password.description")}
      icon={mdiLockReset}
      status={state.summaryStatus()}
      statusTone={state.summaryTone()}
      title={messageTranslate("shell.nav.password")}
    >
      <ul class="m-0 mt-1 list-none p-0">
        <AccountRow actions={props.action} title={state.summaryValue()} />
      </ul>
    </AccountPanel>
  )
}
