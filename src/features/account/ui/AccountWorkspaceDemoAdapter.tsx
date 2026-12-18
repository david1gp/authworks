import { AccountAccessDemoAdapter } from "./AccountAccessDemoAdapter.js"
import { AccountDemoAdapter } from "./AccountDemoAdapter.js"
import { AccountExportCard } from "./AccountExportCard.js"
import { AccountSecurityDemoAdapter } from "./AccountSecurityDemoAdapter.js"
import { AccountTileGrid } from "./AccountTileGrid.js"
import { AccountWorkspace } from "./AccountWorkspace.js"
import { AccountWorkspaceToolbar } from "./AccountWorkspaceToolbar.js"
import { accountWorkspaceDemoAdapterStateCreate } from "./accountWorkspaceDemoAdapterStateCreate.js"

export function AccountWorkspaceDemoAdapter() {
  const state = accountWorkspaceDemoAdapterStateCreate()
  const userLabel = () => {
    const user = state.profile.page.user.get()
    return user?.profile.displayName || user?.email || user?.userName || ""
  }
  return (
    <AccountWorkspace
      headerActions={<AccountWorkspaceToolbar administrationHref="/demo/admin" />}
      userLabel={userLabel()}
      access={
        <AccountTileGrid layout="halves">
          <AccountAccessDemoAdapter screen="organizations" showFixtureHeader={false} />
          <AccountAccessDemoAdapter screen="consents" showFixtureHeader={false} />
        </AccountTileGrid>
      }
      dangerZone={
        <AccountTileGrid layout="halves">
          <AccountExportCard
            exportErrorDetail={state.profile.page.exportErrorDetail.get()}
            exportPending={state.profile.page.exportPending.get()}
            onExportDownload={() => void state.profile.page.exportDownload()}
          />
          <AccountDemoAdapter kind="delete" path="/demo/account" showFixtureHeader={false} />
        </AccountTileGrid>
      }
      devicesApplications={
        <AccountSecurityDemoAdapter screen="devices" showFixtureHeader={false} state={state.devices} />
      }
      profile={
        <AccountDemoAdapter
          kind="overview"
          path="/demo/account"
          securityProgress={state.securityProgress}
          showFixtureHeader={false}
          state={state.profile}
        />
      }
      security={
        <AccountSecurityDemoAdapter
          passwordAction={
            <AccountDemoAdapter
              hasPassword={() => state.security.methods().password.available}
              kind="password"
              onPasswordChanged={() => state.security.reload()}
              passwordActionOnly
              path="/demo/account"
              showFixtureHeader={false}
            />
          }
          screen="overview"
          showFixtureHeader={false}
          state={state.security}
        />
      }
    />
  )
}
