import { type JSX } from "@solidjs/web"
import { AccountFactorsSection } from "./AccountFactorsSection.js"
import { AccountIdentitiesSection } from "./AccountIdentitiesSection.js"
import { AccountPasskeysSection } from "./AccountPasskeysSection.js"
import { AccountPasswordSection } from "./AccountPasswordSection.js"
import { AccountRecoveryCodesSection } from "./AccountRecoveryCodesSection.js"
import { AccountTileGrid } from "./AccountTileGrid.js"
import type { AccountSecurityViewState } from "./accountSecurityViewState.js"

/**
 * Five security tiles in one responsive grid: two columns from `md`, and from `xl` three tiles in the first
 * row and two wider ones in the second, so no cell stays empty. Each tile carries its stable anchor id
 * (`#security-passkeys` and so on).
 */
export function AccountSecurityManagement(props: {
  readonly passwordAction?: JSX.Element
  readonly state: AccountSecurityViewState
}) {
  return (
    <AccountTileGrid layout="five" securityGrid>
      <AccountPasskeysSection state={props.state} />
      <AccountFactorsSection state={props.state} />
      <AccountIdentitiesSection state={props.state} />
      <AccountPasswordSection action={props.passwordAction} state={props.state} />
      <AccountRecoveryCodesSection state={props.state} />
    </AccountTileGrid>
  )
}
