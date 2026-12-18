import { AccountAccessProductionAdapter } from "./AccountAccessProductionAdapter.js"
import { AccountExportCard } from "./AccountExportCard.js"
import { AccountOrganizationAccessProductionAdapter } from "./AccountOrganizationAccessProductionAdapter.js"
import { AccountProductionAdapter } from "./AccountProductionAdapter.js"
import { AccountSecurityProductionAdapter } from "./AccountSecurityProductionAdapter.js"
import { AccountTileGrid } from "./AccountTileGrid.js"
import { AccountWorkspace } from "./AccountWorkspace.js"
import { AccountWorkspaceToolbar } from "./AccountWorkspaceToolbar.js"
import { accountWorkspaceProductionAdapterStateCreate } from "./accountWorkspaceProductionAdapterStateCreate.js"

export function AccountWorkspaceProductionAdapter(props: { readonly realmId: string }) {
  const state = accountWorkspaceProductionAdapterStateCreate(() => props.realmId)
  return (
    <AccountWorkspace
      headerActions={<AccountWorkspaceToolbar administrationHref={state.administrationHref()} />}
      userLabel={state.userLabel()}
      access={
        <AccountTileGrid layout="halves">
          <AccountOrganizationAccessProductionAdapter />
          <AccountAccessProductionAdapter screen="consents" />
        </AccountTileGrid>
      }
      dangerZone={
        <AccountTileGrid layout="halves">
          <AccountExportCard
            exportErrorDetail={state.profile.exportErrorDetail.get()}
            exportPending={state.profile.exportPending.get()}
            onExportDownload={() => void state.profile.exportDownload()}
          />
          <AccountProductionAdapter kind="delete" />
        </AccountTileGrid>
      }
      devicesApplications={
        <AccountSecurityProductionAdapter realmId={props.realmId} screen="devices" state={state.devices} />
      }
      profile={
        <AccountProductionAdapter kind="overview" securityProgress={state.securityProgress} state={state.profile} />
      }
      security={
        <AccountSecurityProductionAdapter
          passwordAction={
            <AccountProductionAdapter
              hasPassword={() => state.security.methods().password.available}
              kind="password"
              onPasswordChanged={() => state.security.reload()}
              passwordActionOnly
            />
          }
          realmId={props.realmId}
          screen="overview"
          state={state.security}
        />
      }
    />
  )
}
