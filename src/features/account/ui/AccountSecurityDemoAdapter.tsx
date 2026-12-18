import { type JSX } from "@solidjs/web"
import { AccountConfirmDialog } from "./AccountConfirmDialog.js"
import { AccountSecurityView } from "./AccountSecurityView.js"
import { accountSecurityDemoStateCreate } from "./accountSecurityDemoStateCreate.js"
import type { AccountSecurityScreen } from "./accountSecurityScreenSchema.js"

export function AccountSecurityDemoAdapter(props: {
  readonly passwordAction?: JSX.Element
  readonly screen: AccountSecurityScreen
  readonly showFixtureHeader?: boolean
  readonly state?: ReturnType<typeof accountSecurityDemoStateCreate>
}) {
  const state = props.state ?? accountSecurityDemoStateCreate(() => props.screen)
  return (
    <div class="contents">
      <AccountSecurityView passwordAction={props.passwordAction} state={state} />
      <AccountConfirmDialog state={state.confirmation} />
    </div>
  )
}
