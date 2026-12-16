import { mdiOfficeBuildingOutline } from "@adaptive-ds/mdi/mdiOfficeBuildingOutline.js"
import { Show } from "solid-js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { OrganizationMe } from "../../organizations/public/organizationMeSchema.js"
import type { AccountEffectiveAccessGroup } from "../public/accountEffectiveAccessGroupSchema.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountOrganizationPanel } from "./AccountOrganizationPanel.js"
import { AccountOrganizationSelector } from "./AccountOrganizationSelector.js"
import { AccountStateBoundary } from "./AccountStateBoundary.js"
import type { AccountAccessStatus } from "./accountAccessStatusSchema.js"
import { accountOrganizationAccessViewStateCreate } from "./accountOrganizationAccessViewStateCreate.js"

export function AccountOrganizationAccessView(props: {
  readonly activeOrganizationId?: string
  readonly effectiveAccessError?: string
  readonly effectiveAccessGroup?: AccountEffectiveAccessGroup
  readonly effectiveAccessNextPageToken?: string
  readonly effectiveAccessPending: boolean
  readonly effectiveAccessStatus: AccountAccessStatus
  readonly onEffectiveAccessLoadMore: () => void
  readonly onEffectiveAccessRetry: () => void
  readonly onOrganizationRetry: () => void
  readonly onOrganizationSelect: (organizationId: string) => void
  readonly organizationError?: string
  readonly organizations: readonly OrganizationMe[]
  readonly organizationStatus: AccountAccessStatus
  readonly viewedOrganization?: OrganizationMe
  readonly viewedOrganizationId?: string
}) {
  const state = accountOrganizationAccessViewStateCreate({
    effectiveAccessError: () => props.effectiveAccessError,
    activeOrganizationId: () => props.activeOrganizationId,
    effectiveAccessStatus: () => props.effectiveAccessStatus,
    organizationError: () => props.organizationError,
    organizationStatus: () => props.organizationStatus,
    organizations: () => props.organizations,
  })

  return (
    <AccountPanel
      description={messageTranslate("account.access.organizationDescription")}
      facts={state.organizationFacts()}
      icon={mdiOfficeBuildingOutline}
      manageLabel={messageTranslate("account.tile.manage")}
      title={messageTranslate("shell.nav.organizations")}
    >
      <AccountStateBoundary
        detail={state.organizationBoundary().detail}
        onRetry={props.onOrganizationRetry}
        state={state.organizationBoundary().state}
      >
        <Show when={props.organizations.length > 1}>
          <div class="mt-1">
            <AccountOrganizationSelector
              activeOrganizationId={props.activeOrganizationId}
              onSelect={props.onOrganizationSelect}
              organizations={props.organizations}
              panelId="account-access-organization-panel"
              viewedOrganizationId={props.viewedOrganizationId}
            />
          </div>
        </Show>

        <Show
          when={props.viewedOrganization}
          fallback={
            <p class="m-0 px-3 py-3 text-sm text-muted-foreground">
              {messageTranslate("account.access.organizationEmpty")}
            </p>
          }
        >
          {(membership) => (
            <AccountOrganizationPanel
              active={props.organizations.length > 1 && membership().organization.id === props.activeOrganizationId}
              effectiveAccessBoundary={state.effectiveAccessBoundary()}
              effectiveAccessNextPageToken={props.effectiveAccessNextPageToken}
              effectiveAccessPending={props.effectiveAccessPending}
              group={props.effectiveAccessGroup}
              id="account-access-organization-panel"
              tabPanel={props.organizations.length > 1 && props.organizations.length <= 8}
              membership={membership()}
              onEffectiveAccessLoadMore={props.onEffectiveAccessLoadMore}
              onEffectiveAccessRetry={props.onEffectiveAccessRetry}
            />
          )}
        </Show>
      </AccountStateBoundary>
    </AccountPanel>
  )
}
