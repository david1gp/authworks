import { AccountFactorsSection } from "./AccountFactorsSection.js"
import { AccountIdentitiesSection } from "./AccountIdentitiesSection.js"
import { AccountPasswordSection } from "./AccountPasswordSection.js"
import { AccountPasskeysSection } from "./AccountPasskeysSection.js"
import { AccountRecoveryCodesSection } from "./AccountRecoveryCodesSection.js"
import { accountSecuritySectionIds } from "./accountSecuritySectionIds.js"
import type { AccountSecurityViewState } from "./accountSecurityViewState.js"
import { type JSX } from "@solidjs/web"

/**
 * Five security panels in one responsive grid: two columns from `md`, and a six-track grid from `xl` where
 * the first row holds three panels and the second two wider ones, so no cell stays empty.
 */
export function AccountSecurityManagement(props: {
  readonly passwordAction?: JSX.Element
  readonly state: AccountSecurityViewState
}) {
  return (
    <div
      class="grid min-w-0 items-stretch gap-3 md:grid-cols-2 xl:grid-cols-6 [&>*]:min-w-0"
      data-account-security-grid
    >
      <div class="min-w-0 scroll-mt-28 xl:col-span-2" id={accountSecuritySectionIds.passkeys}>
        <AccountPasskeysSection state={props.state} />
      </div>
      <div class="min-w-0 scroll-mt-28 xl:col-span-2" id={accountSecuritySectionIds.factors}>
        <AccountFactorsSection state={props.state} />
      </div>
      <div class="min-w-0 scroll-mt-28 md:col-span-2 xl:col-span-2" id={accountSecuritySectionIds.identities}>
        <AccountIdentitiesSection state={props.state} />
      </div>
      <div class="min-w-0 scroll-mt-28 xl:col-span-3" id={accountSecuritySectionIds.password}>
        <AccountPasswordSection action={props.passwordAction} state={props.state} />
      </div>
      <div class="min-w-0 scroll-mt-28 xl:col-span-3" id={accountSecuritySectionIds.recoveryCodes}>
        <AccountRecoveryCodesSection state={props.state} />
      </div>
    </div>
  )
}
