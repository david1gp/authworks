import { mdiChevronRight } from "@adaptive-ds/mdi/mdiChevronRight.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiPlus } from "@adaptive-ds/mdi/mdiPlus.js"
import { Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedCopyableId } from "../../../ui/authenticated/AuthenticatedCopyableId.js"
import { AuthenticatedCopyReveal } from "../../../ui/authenticated/AuthenticatedCopyReveal.js"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedPageToolbar } from "../../../ui/authenticated/AuthenticatedPageToolbar.js"
import { AuthenticatedPagination } from "../../../ui/authenticated/AuthenticatedPagination.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedSelect } from "../../../ui/authenticated/AuthenticatedSelect.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import type { Organization } from "../public/organizationSchema.js"
import { OrganizationAdminNotice } from "./OrganizationAdminNotice.js"
import { OrganizationAdminRefusalNotice } from "./OrganizationAdminRefusalNotice.js"
import { OrganizationAdminState } from "./OrganizationAdminState.js"
import type { OrganizationAdminStatus } from "./organizationAdminStatusSchema.js"
import { organizationAdminStatusTone } from "./organizationAdminStatusTone.js"

export function OrganizationAdminListView(props: {
  readonly createName: string
  readonly createOpen: boolean
  readonly detailHrefBuild: (organizationId: string) => string
  readonly error?: string
  readonly nextPageAvailable: boolean
  readonly notice?: string
  /** A refused action on this screen, shown inline. */
  readonly refusal?: ProductionErrorDetailValue
  /** A refused submit of the create dialog, shown inside it. */
  readonly dialogRefusal?: ProductionErrorDetailValue
  readonly onCreateNameInput: (value: string) => void
  readonly onCreateOpenChange: (open: boolean) => void
  readonly onCreateSubmit: (event: SubmitEvent) => void
  readonly onNextPage: () => void
  readonly onPreviousPage: () => void
  readonly onRetry: () => void
  readonly onSearchInput: (value: string) => void
  readonly onStatusInput: (value: string) => void
  readonly organizations: readonly Organization[]
  readonly pendingId?: string
  readonly previousPageAvailable: boolean
  readonly search: string
  readonly reloading?: boolean
  readonly status: OrganizationAdminStatus
  readonly statusFilter: string
  readonly validationMessage?: string
}) {
  const statusOptions = () => ["active", "inactive", "all"]
  const columns = (): AuthenticatedDataTableColumn<Organization>[] => [
    {
      cell: (organization) => (
        <a
          class="block truncate font-medium text-foreground hover:text-accent hover:underline"
          href={props.detailHrefBuild(organization.id)}
        >
          {organization.name}
        </a>
      ),
      header: messageTranslate("admin.organizations.list.name"),
      key: "name",
    },
    {
      cell: (organization) => <span class="font-mono text-xs text-muted-foreground">{organization.slug ?? "—"}</span>,
      header: messageTranslate("admin.teams.slug"),
      key: "slug",
    },
    {
      cell: (organization) => (
        <AuthenticatedCopyReveal>
          <AuthenticatedCopyableId label={messageTranslate("admin.redesign.id")} value={organization.id} />
        </AuthenticatedCopyReveal>
      ),
      header: messageTranslate("admin.redesign.id"),
      key: "id",
    },
    {
      cell: (organization) => (
        <AuthenticatedStatus
          label={messageTranslate(`admin.organizations.statusValue.${organization.status}`)}
          tone={organizationAdminStatusTone(organization.status)}
        />
      ),
      header: messageTranslate("admin.organizations.status"),
      key: "status",
    },
    {
      cell: (organization) => <AuthenticatedRelativeTime value={organization.createdAt} />,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.organizations.detail.created"),
      key: "created",
    },
    {
      align: "end",
      cell: (organization) => (
        <AuthenticatedIconButton
          href={props.detailHrefBuild(organization.id)}
          icon={mdiChevronRight}
          label={`${messageTranslate("admin.organizations.detailTitle")}: ${organization.name}`}
        />
      ),
      class: "w-0 whitespace-nowrap",
      header: messageTranslate("admin.redesign.actions"),
      key: "actions",
    },
  ]
  return (
    <section aria-label={messageTranslate("admin.organizations.list.title")} class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <AuthenticatedPageHeader
        title={messageTranslate("admin.organizations.list.title")}
        meta={
          <span>
            {props.organizations.length} {messageTranslate("admin.redesign.organizations")}
          </span>
        }
        actions={
          <AuthenticatedDialog
            description={messageTranslate("admin.organizations.list.description")}
            onOpenChange={props.onCreateOpenChange}
            open={props.createOpen}
            title={messageTranslate("admin.organizations.list.create")}
            triggerLabel={messageTranslate("admin.organizations.list.create")}
            triggerIcon={mdiPlus}
            variant="filledBlue"
          >
            <form class="grid gap-3" onSubmit={props.onCreateSubmit}>
              <div class="grid gap-1.5">
                <Label class="text-sm font-medium" for="organization-name">
                  {messageTranslate("admin.organizations.list.name")}
                </Label>
                <AuthenticatedInput
                  id="organization-name"
                  onInput={(event) => props.onCreateNameInput(event.currentTarget.value)}
                  value={props.createName}
                />
              </div>
              <Show when={props.dialogRefusal}>{(detail) => <OrganizationAdminRefusalNotice detail={detail()} />}</Show>
              <Show when={props.validationMessage}>
                {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
              </Show>
              <div class="flex justify-end gap-2">
                <AuthenticatedButton
                  disabled={props.pendingId === "organization:create"}
                  icon={mdiContentSave}
                  type="submit"
                  variant="filledBlue"
                >
                  {messageTranslate("common.save")}
                </AuthenticatedButton>
              </div>
            </form>
          </AuthenticatedDialog>
        }
      />
      <AuthenticatedPageToolbar label={messageTranslate("admin.organizations.list.title")}>
        <div class="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Label class="sr-only" for="organization-search">
            {messageTranslate("admin.organizations.list.search")}
          </Label>
          <AuthenticatedInput
            class="w-full sm:w-72"
            id="organization-search"
            onInput={(event) => props.onSearchInput(event.currentTarget.value)}
            placeholder={messageTranslate("admin.organizations.list.search")}
            value={props.search}
          />
          <Label class="sr-only" for="organization-status">
            {messageTranslate("admin.organizations.status")}
          </Label>
          <AuthenticatedSelect
            aria-label={messageTranslate("admin.organizations.status")}
            getOptions={statusOptions}
            id="organization-status"
            valueSignal={{ get: () => props.statusFilter, set: props.onStatusInput }}
            valueText={(value) =>
              value === "all"
                ? messageTranslate("admin.organizations.list.statusAll")
                : messageTranslate(`admin.organizations.statusValue.${value as "active" | "inactive"}`)
            }
          />
        </div>
      </AuthenticatedPageToolbar>

      <OrganizationAdminNotice notice={props.notice} refusal={props.refusal} />

      <OrganizationAdminState
        emptyDetail={messageTranslate("admin.organizations.list.empty")}
        error={props.error}
        onRetry={props.onRetry}
        reloading={props.reloading}
        status={props.status}
      >
        <AuthenticatedSection>
          <AuthenticatedDataTable
            bare
            caption={messageTranslate("admin.organizations.list.title")}
            columns={columns()}
            rowKey={(organization) => organization.id}
            rows={props.organizations}
          />
          <AuthenticatedPagination
            nextAvailable={props.nextPageAvailable}
            onNext={props.onNextPage}
            onPrevious={props.onPreviousPage}
            previousAvailable={props.previousPageAvailable}
          />
        </AuthenticatedSection>
      </OrganizationAdminState>
    </section>
  )
}
