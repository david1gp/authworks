import { mdiBriefcaseAccountOutline } from "@adaptive-ds/mdi/mdiBriefcaseAccountOutline.js"
import { mdiChevronDown } from "@adaptive-ds/mdi/mdiChevronDown.js"
import { For, Show } from "solid-js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedFieldList } from "../../../ui/authenticated/AuthenticatedFieldList.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { OrganizationMe } from "../../organizations/public/organizationMeSchema.js"
import type { AccountEffectiveAccessGroup } from "../public/accountEffectiveAccessGroupSchema.js"
import { AccountDisclosure } from "./AccountDisclosure.js"
import { AccountOrganizationBrandMark } from "./AccountOrganizationBrandMark.js"
import { AccountRoleList } from "./AccountRoleList.js"
import { AccountRow } from "./AccountRow.js"
import { AccountStateBoundary } from "./AccountStateBoundary.js"
import { accountAccessBoundaryStateGet } from "./accountAccessBoundaryStateGet.js"
import { accountEffectiveAccessSourceGet } from "./accountEffectiveAccessSourceGet.js"
import { accountOrganizationPanelStateCreate } from "./accountOrganizationPanelStateCreate.js"

/**
 * Detail of the organization selected in the Access panel: a compact identity row, a facts grid for the
 * membership and organization permissions, and the effective project access as dense rows. It shows only
 * member-visible, organization-scoped data; viewing an organization never changes the session context.
 */
export function AccountOrganizationPanel(props: {
  readonly active: boolean
  readonly effectiveAccessBoundary: ReturnType<typeof accountAccessBoundaryStateGet>
  readonly effectiveAccessNextPageToken?: string
  readonly effectiveAccessPending: boolean
  readonly group?: AccountEffectiveAccessGroup
  readonly id: string
  readonly membership: OrganizationMe
  readonly onEffectiveAccessLoadMore: () => void
  readonly onEffectiveAccessRetry: () => void
  readonly tabPanel: boolean
}) {
  const state = accountOrganizationPanelStateCreate({
    group: () => props.group,
    organizationId: () => props.membership.organization.id,
  })
  return (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: Both conditional roles support aria-labelledby.
    <div
      aria-labelledby={`${props.id}-membership-title`}
      class="grid min-w-0 [&>*]:min-w-0"
      id={props.id}
      role={props.tabPanel ? "tabpanel" : "region"}
    >
      <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
        <AccountOrganizationBrandMark branding={props.membership.branding} class="size-9" />
        <div class="min-w-0 flex-1">
          <h4 class="m-0 truncate text-sm font-semibold" id={`${props.id}-membership-title`}>
            {props.membership.organization.name}
          </h4>
          <p class="m-0 min-w-0 truncate font-mono text-xs text-muted-foreground">{props.membership.organization.id}</p>
        </div>
        <div class="flex min-w-0 flex-wrap items-center gap-1.5">
          <AuthenticatedStatus
            label={messageTranslate(`admin.organizations.statusValue.${props.membership.organization.status}`)}
            tone={props.membership.organization.status === "active" ? "success" : "neutral"}
          />
          <Show when={props.active}>
            <AuthenticatedStatus label={messageTranslate("account.access.active")} tone="accent" />
          </Show>
        </div>
      </div>

      <div class="border-t border-border-subtle px-3 py-3">
        <AuthenticatedFieldList
          fields={[
            {
              label: messageTranslate("account.access.membership"),
              value: <AccountRoleList values={props.membership.membership.roles} />,
            },
            {
              label: messageTranslate("account.access.organizationAccess"),
              value:
                state.organizationPermissions().length > 0 ? (
                  <span class="font-normal text-muted-foreground">
                    {messageTranslate("account.access.effectivePermissions", {
                      permissions: state.organizationPermissions().join(", "),
                    })}
                  </span>
                ) : (
                  <span class="font-normal text-muted-foreground">
                    {messageTranslate("account.access.organizationPermissionsEmpty")}
                  </span>
                ),
              wide: true,
            },
          ]}
        />
      </div>

      <AccountStateBoundary
        detail={props.effectiveAccessBoundary.detail}
        onRetry={props.onEffectiveAccessRetry}
        state={props.effectiveAccessBoundary.state}
      >
        <div
          class="border-t border-border-subtle"
          role="group"
          aria-label={messageTranslate("account.access.effectiveTitle")}
        >
          <h4 class="m-0 px-3 pt-2.5 text-xs font-semibold text-muted-foreground">
            {messageTranslate("account.access.effectiveTitle")}
          </h4>
          <Show
            when={state.projectEntries().length > 0}
            fallback={
              <p class="m-0 px-3 py-2.5 text-sm text-muted-foreground">
                {messageTranslate("account.access.effectiveEmpty")}
              </p>
            }
          >
            <ul class="m-0 mt-1 list-none divide-y divide-border-subtle p-0">
              <For each={state.projectEntries()}>
                {(entry) => {
                  const source = () => accountEffectiveAccessSourceGet(entry)
                  return (
                    <AccountRow
                      badges={
                        <Show when={entry.project?.status}>
                          {(status) => (
                            <AuthenticatedStatus
                              label={messageTranslate(`admin.projects.statusValue.${status()}`)}
                              tone={status() === "active" ? "success" : "neutral"}
                            />
                          )}
                        </Show>
                      }
                      class="items-start py-2"
                      icon={mdiBriefcaseAccountOutline}
                      subtitle={
                        <span class="grid gap-0.5">
                          <span>{messageTranslate("account.access.roles", { roles: entry.roleKeys.join(", ") })}</span>
                          <span class="truncate font-mono">
                            {messageTranslate("account.access.effectiveSource", { source: source() })}
                          </span>
                          <Show when={entry.grant}>
                            {(grant) => (
                              <span class="flex min-w-0 flex-wrap items-center gap-1">
                                <span class="truncate font-mono">{grant().grantedOrganizationId}</span>
                                <AccountRoleList values={grant().roleKeys} />
                              </span>
                            )}
                          </Show>
                        </span>
                      }
                      title={<h5 class="m-0 truncate text-sm font-medium">{entry.project?.name}</h5>}
                    >
                      <AccountDisclosure
                        class="mt-1.5"
                        summary={messageTranslate("account.access.permissionsToggle", {
                          count: String(entry.permissions.length),
                          source: source(),
                        })}
                      >
                        <p class="m-0 min-w-0 text-xs text-muted-foreground">
                          {messageTranslate("account.access.effectivePermissions", {
                            permissions: entry.permissions.join(", "),
                          })}
                        </p>
                      </AccountDisclosure>
                    </AccountRow>
                  )
                }}
              </For>
            </ul>
          </Show>
          <Show when={props.effectiveAccessNextPageToken}>
            <div class="border-t border-border-subtle px-3 py-2">
              <AuthenticatedButton
                disabled={props.effectiveAccessPending}
                icon={mdiChevronDown}
                onClick={props.onEffectiveAccessLoadMore}
                type="button"
                variant="outline"
              >
                {messageTranslate("account.access.loadMore")}
              </AuthenticatedButton>
            </div>
          </Show>
        </div>
      </AccountStateBoundary>
    </div>
  )
}
