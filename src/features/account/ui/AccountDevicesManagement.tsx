import { AccountRefreshTokensSection } from "./AccountRefreshTokensSection.js"
import { AccountSecurityHistorySection } from "./AccountSecurityHistorySection.js"
import { AccountSessionsSection } from "./AccountSessionsSection.js"
import { AccountTileGrid } from "./AccountTileGrid.js"
import type { AccountSecurityViewState } from "./accountSecurityViewState.js"

/** Sessions, applications and recent activity as three tiles in one grid, so an opened area spans the row. */
export function AccountDevicesManagement(props: { readonly state: AccountSecurityViewState }) {
  return (
    <AccountTileGrid>
      <AccountSessionsSection state={props.state} />
      <AccountRefreshTokensSection state={props.state} />
      <AccountSecurityHistorySection state={props.state} />
    </AccountTileGrid>
  )
}
