import { mdiCancel } from "@adaptive-ds/mdi/mdiCancel.js"
import { mdiCheckCircle } from "@adaptive-ds/mdi/mdiCheckCircle.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiDelete } from "@adaptive-ds/mdi/mdiDelete.js"
import { mdiKeyOutline } from "@adaptive-ds/mdi/mdiKeyOutline.js"
import { mdiRobotOutline } from "@adaptive-ds/mdi/mdiRobotOutline.js"
import { useLocation } from "@solidjs/router"
import { For, Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedCardGrid } from "../../../ui/authenticated/AuthenticatedCardGrid.js"
import { AuthenticatedCopyableId } from "../../../ui/authenticated/AuthenticatedCopyableId.js"
import { AuthenticatedCopyReveal } from "../../../ui/authenticated/AuthenticatedCopyReveal.js"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedFieldList } from "../../../ui/authenticated/AuthenticatedFieldList.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedLinkCard } from "../../../ui/authenticated/AuthenticatedLinkCard.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { AuthenticatedTabs } from "../../../ui/authenticated/AuthenticatedTabs.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import { authenticatedTabHrefBuild } from "../../../ui/authenticated/authenticatedTabHrefBuild.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionStatePanel } from "../../../ui/production/ProductionStatePanel.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import type { OrganizationMembership } from "../public/organizationMembershipSchema.js"
import type { Organization } from "../public/organizationSchema.js"
import { OrganizationAdminNotice } from "./OrganizationAdminNotice.js"
import { OrganizationAdminState } from "./OrganizationAdminState.js"
import type { OrganizationAdminStatus } from "./organizationAdminStatusSchema.js"
import { organizationAdminStatusTone } from "./organizationAdminStatusTone.js"

type DetailTab = "machines" | "members" | "settings"

export function OrganizationAdminDetailView(props: {
  readonly backHref: string
  readonly error?: string
  readonly machineCredentialsHref: string
  readonly machinesHref: string
  readonly memberships: readonly OrganizationMembership[]
  readonly membershipsHref: string
  readonly name: string
  readonly notice?: string
  /** A refused action on this screen, shown inline. */
  readonly refusal?: ProductionErrorDetailValue
  readonly onLifecycleSet: (status: "active" | "inactive" | "removed") => void
  readonly onNameInput: (value: string) => void
  readonly onRenameSubmit: (event: SubmitEvent) => void
  readonly onRetry: () => void
  readonly onSlugInput: (value: string) => void
  readonly onSlugSubmit: (event: SubmitEvent) => void
  readonly organization?: Organization
  readonly pendingId?: string
  readonly slug: string
  readonly reloading?: boolean
  readonly status: OrganizationAdminStatus
}) {
  const location = useLocation()
  const tab = (): DetailTab => {
    const value = new URLSearchParams(location.search).get("tab")
    return value === "members" || value === "machines" ? value : "settings"
  }
  const tabHref = (value: DetailTab) =>
    authenticatedTabHrefBuild({
      defaultTab: "settings",
      pathname: location.pathname,
      search: location.search,
      tab: value,
    })
  const busy = () => props.pendingId !== undefined
  const membershipColumns = (): AuthenticatedDataTableColumn<OrganizationMembership>[] => [
    {
      cell: (membership) => (
        <span class="flex min-w-0 flex-wrap items-baseline gap-x-2" title={membership.userId}>
          <span class="font-medium">{membership.displayName?.trim() || membership.email || membership.userId}</span>
          <Show when={membership.email}>
            <span class="text-xs text-muted-foreground">{membership.email}</span>
          </Show>
        </span>
      ),
      header: messageTranslate("admin.organizations.memberships.user"),
      key: "user",
    },
    {
      cell: (membership) => (
        <span class="flex flex-wrap gap-1">
          <For each={membership.roles}>
            {(role) => <span class="rounded-control border border-border-subtle px-2 py-0.5 text-xs">{role}</span>}
          </For>
        </span>
      ),
      header: messageTranslate("admin.organizations.memberships.roles"),
      key: "roles",
    },
  ]
  return (
    <section aria-label={messageTranslate("admin.organizations.detailTitle")} class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <OrganizationAdminState
        emptyDetail={messageTranslate("admin.organizations.list.empty")}
        error={props.error}
        onRetry={props.onRetry}
        reloading={props.reloading}
        status={props.status}
      >
        <Show when={props.organization}>
          {(organization) => (
            <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
              <AuthenticatedPageHeader
                actions={
                  <>
                    <Show when={organization().status !== "active"}>
                      <AuthenticatedIconButton
                        disabled={busy()}
                        icon={mdiCheckCircle}
                        label={messageTranslate("admin.organizations.lifecycle.activate")}
                        onClick={() => props.onLifecycleSet("active")}
                      />
                    </Show>
                    <Show when={organization().status === "active"}>
                      <AuthenticatedIconButton
                        disabled={busy()}
                        icon={mdiCancel}
                        label={messageTranslate("admin.organizations.lifecycle.deactivate")}
                        onClick={() => props.onLifecycleSet("inactive")}
                      />
                    </Show>
                    <Show when={organization().status !== "removed"}>
                      <AuthenticatedIconButton
                        disabled={busy()}
                        icon={mdiDelete}
                        label={messageTranslate("admin.organizations.lifecycle.remove")}
                        onClick={() => props.onLifecycleSet("removed")}
                        tone="danger"
                      />
                    </Show>
                  </>
                }
                meta={
                  <>
                    <a class="text-muted-foreground hover:text-foreground" href={props.backHref}>
                      {messageTranslate("admin.organizations.list.title")}
                    </a>
                    <AuthenticatedStatus
                      label={messageTranslate(`admin.organizations.statusValue.${organization().status}`)}
                      tone={organizationAdminStatusTone(organization().status)}
                    />
                  </>
                }
                title={organization().name}
              />

              <OrganizationAdminNotice notice={props.notice} refusal={props.refusal} />

              <AuthenticatedFieldList
                class="rounded-panel border border-border-subtle bg-background px-4 py-3"
                fields={[
                  {
                    label: messageTranslate("admin.redesign.id"),
                    value: (
                      <AuthenticatedCopyReveal>
                        <AuthenticatedCopyableId
                          full
                          label={messageTranslate("admin.redesign.id")}
                          value={organization().id}
                        />
                      </AuthenticatedCopyReveal>
                    ),
                  },
                  { identifier: true, label: messageTranslate("admin.teams.slug"), value: organization().slug },
                  {
                    label: messageTranslate("admin.organizations.detail.realm"),
                    value: (
                      <AuthenticatedCopyReveal>
                        <AuthenticatedCopyableId
                          label={messageTranslate("admin.organizations.detail.realm")}
                          value={organization().realmId}
                        />
                      </AuthenticatedCopyReveal>
                    ),
                  },
                  {
                    label: messageTranslate("admin.organizations.detail.created"),
                    value: <AuthenticatedRelativeTime value={organization().createdAt} />,
                  },
                  {
                    label: messageTranslate("admin.organizations.detail.updated"),
                    value: <AuthenticatedRelativeTime value={organization().updatedAt} />,
                  },
                ]}
              />

              <AuthenticatedTabs
                active={tab()}
                items={[
                  {
                    href: tabHref("settings"),
                    label: messageTranslate("admin.organizations.detail.settingsTitle"),
                    value: "settings",
                  },
                  {
                    count: props.memberships.length,
                    href: tabHref("members"),
                    label: messageTranslate("admin.organizations.memberships.title"),
                    value: "members",
                  },
                  {
                    href: tabHref("machines"),
                    label: messageTranslate("shell.nav.machineUsers"),
                    value: "machines",
                  },
                ]}
                label={messageTranslate("admin.organizations.detailTitle")}
              />

              <Show when={tab() === "settings"}>
                <div class="grid min-w-0 gap-3 xl:grid-cols-2">
                  <form
                    class="grid min-w-0 gap-1.5 rounded-panel border border-border-subtle bg-background p-4"
                    onSubmit={props.onRenameSubmit}
                  >
                    <Label class="text-sm font-medium" for="organization-detail-name">
                      {messageTranslate("admin.organizations.list.name")}
                    </Label>
                    <div class="flex items-center gap-2">
                      <AuthenticatedInput
                        id="organization-detail-name"
                        onInput={(event) => props.onNameInput(event.currentTarget.value)}
                        value={props.name}
                      />
                      <AuthenticatedButton disabled={busy()} icon={mdiContentSave} type="submit" variant="filledBlue">
                        {messageTranslate("common.save")}
                      </AuthenticatedButton>
                    </div>
                  </form>
                  <form
                    class="grid min-w-0 gap-1.5 rounded-panel border border-border-subtle bg-background p-4"
                    onSubmit={props.onSlugSubmit}
                  >
                    <Label class="text-sm font-medium" for="organization-detail-slug">
                      {messageTranslate("admin.teams.slug")}
                    </Label>
                    <div class="flex items-center gap-2">
                      <AuthenticatedInput
                        id="organization-detail-slug"
                        onInput={(event) => props.onSlugInput(event.currentTarget.value)}
                        value={props.slug}
                      />
                      <AuthenticatedButton disabled={busy()} icon={mdiContentSave} type="submit" variant="filledBlue">
                        {messageTranslate("common.save")}
                      </AuthenticatedButton>
                    </div>
                    <p class="m-0 text-xs text-muted-foreground">{messageTranslate("admin.teams.slugHint")}</p>
                  </form>
                </div>
              </Show>

              <Show when={tab() === "members"}>
                <AuthenticatedSection
                  actions={
                    <a class="text-xs font-medium text-accent hover:underline" href={props.membershipsHref}>
                      {messageTranslate("shell.nav.users")}
                    </a>
                  }
                  title={messageTranslate("admin.organizations.memberships.title")}
                >
                  <Show
                    when={props.memberships.length > 0}
                    fallback={
                      <ProductionStatePanel
                        compact
                        detail={messageTranslate("admin.organizations.memberships.empty")}
                        state="empty"
                      />
                    }
                  >
                    <AuthenticatedDataTable
                      bare
                      caption={messageTranslate("admin.organizations.memberships.title")}
                      columns={membershipColumns()}
                      rowKey={(membership) => membership.userId}
                      rows={props.memberships}
                    />
                  </Show>
                </AuthenticatedSection>
              </Show>

              <Show when={tab() === "machines"}>
                <AuthenticatedCardGrid label={messageTranslate("shell.nav.machineUsers")}>
                  <AuthenticatedLinkCard
                    description={messageTranslate("admin.organizations.memberships.title")}
                    href={props.machinesHref}
                    icon={mdiRobotOutline}
                    title={messageTranslate("shell.nav.machineUsers")}
                  />
                  <AuthenticatedLinkCard
                    description={messageTranslate("admin.machine.secret.title")}
                    href={props.machineCredentialsHref}
                    icon={mdiKeyOutline}
                    title={messageTranslate("shell.nav.credentialsTokens")}
                  />
                </AuthenticatedCardGrid>
              </Show>
            </div>
          )}
        </Show>
      </OrganizationAdminState>
    </section>
  )
}
