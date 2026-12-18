import { mdiLockReset } from "@adaptive-ds/mdi/mdiLockReset.js"
import { type JSX } from "@solidjs/web"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { AccountPanel } from "./AccountPanel.js"
import { accountPasswordSectionStateCreate } from "./accountPasswordSectionStateCreate.js"
import { accountSecuritySectionIds } from "./accountSecuritySectionIds.js"
import type { AccountSecurityViewState } from "./accountSecurityViewState.js"

/** Password tile; `action` is the existing change-password dialog trigger rendered as the tile's one action. */
export function AccountPasswordSection(props: {
  readonly action?: JSX.Element
  readonly state: AccountSecurityViewState
}) {
  const state = accountPasswordSectionStateCreate(() => props.state)
  return (
    <AccountPanel
      facts={state.summaryFacts()}
      icon={mdiLockReset}
      id={accountSecuritySectionIds.password}
      status={state.summaryStatus()}
      statusTone={state.summaryTone()}
      tileAction={props.action}
      title={messageTranslate("shell.nav.password")}
    />
  )
}
