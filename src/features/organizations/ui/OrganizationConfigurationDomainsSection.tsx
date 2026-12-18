import { mdiCheck } from "@adaptive-ds/mdi/mdiCheck.js"
import { mdiCheckCircle } from "@adaptive-ds/mdi/mdiCheckCircle.js"
import { mdiContentCopy } from "@adaptive-ds/mdi/mdiContentCopy.js"
import { mdiDeleteOutline } from "@adaptive-ds/mdi/mdiDeleteOutline.js"
import { mdiPlus } from "@adaptive-ds/mdi/mdiPlus.js"
import { Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPagination } from "../../../ui/authenticated/AuthenticatedPagination.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { OrganizationDomain } from "../public/organizationDomainSchema.js"
import { OrganizationAdminNotice } from "./OrganizationAdminNotice.js"
import { OrganizationAdminState } from "./OrganizationAdminState.js"
import type { organizationAdminPageStateCreate } from "./organizationAdminPageStateCreate.js"
import type { organizationAdminScreenStateCreate } from "./organizationAdminScreenStateCreate.js"
import { organizationConfigurationDomainsSectionStateCreate } from "./organizationConfigurationDomainsSectionStateCreate.js"

type ConfigurationPage = ReturnType<typeof organizationAdminPageStateCreate>
type ConfigurationScreen = ReturnType<typeof organizationAdminScreenStateCreate>

/** Domains section: dense table with the verification TXT record (copy on hover), icon verify/remove, and a claim dialog. */
export function OrganizationConfigurationDomainsSection(props: {
  readonly canEdit: boolean
  readonly page: ConfigurationPage
  readonly screen: ConfigurationScreen
}) {
  const state = organizationConfigurationDomainsSectionStateCreate()
  const busy = (domain: OrganizationDomain) => props.page.pendingId() === `domain:${domain.domain}`
  const columns: readonly AuthenticatedDataTableColumn<OrganizationDomain>[] = [
    {
      key: "domain",
      get header() {
        return messageTranslate("admin.configuration.domainName")
      },
      class: "align-top",
      cell: (domain) => (
        <span class="block min-w-0 truncate font-mono text-sm font-medium" title={domain.domain}>
          {domain.domain}
        </span>
      ),
    },
    {
      key: "status",
      get header() {
        return messageTranslate("admin.users.state")
      },
      class: "whitespace-nowrap align-top",
      cell: (domain) => (
        <span class="inline-flex items-center gap-1.5">
          <AuthenticatedStatus
            label={
              domain.verified
                ? messageTranslate("admin.organizations.domains.verified")
                : messageTranslate("admin.organizations.domains.unverified")
            }
            tone={domain.verified ? "success" : "warning"}
          />
          <Show when={domain.isPrimary}>
            <AuthenticatedStatus label={messageTranslate("admin.organizations.domains.primary")} tone="accent" />
          </Show>
        </span>
      ),
    },
    {
      key: "verification",
      get header() {
        return messageTranslate("admin.configuration.verificationHeader")
      },
      class: "w-full max-w-0 align-top",
      cell: (domain) => (
        <Show when={domain.verification}>
          {(verification) => {
            const record = () =>
              `${verification().recordType} ${verification().recordName} ${verification().recordValue}`
            return (
              <span class="group flex min-w-0 items-start gap-1.5">
                <span class="min-w-0 break-all font-mono text-xs text-muted-foreground">{record()}</span>
                <AuthenticatedIconButton
                  class="size-6 shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
                  icon={state.copied() ? mdiCheck : mdiContentCopy}
                  label={
                    state.copied()
                      ? messageTranslate("admin.configuration.copied")
                      : messageTranslate("admin.configuration.copy")
                  }
                  onClick={() => void state.copyRecord(record())}
                />
              </span>
            )
          }}
        </Show>
      ),
    },
    {
      key: "actions",
      get header() {
        return messageTranslate("admin.redesign.actions")
      },
      class: `${authenticatedTableClasses.action} align-top`,
      cell: (domain) => (
        <Show when={props.canEdit}>
          <span class="inline-flex items-center gap-0.5">
            <Show when={!domain.verified}>
              <AuthenticatedIconButton
                disabled={busy(domain)}
                icon={mdiCheckCircle}
                label={messageTranslate("admin.organizations.domains.verify")}
                onClick={() => void props.page.domainVerify(domain.domain)}
              />
            </Show>
            <AuthenticatedIconButton
              disabled={busy(domain)}
              icon={mdiDeleteOutline}
              label={messageTranslate("admin.organizations.domains.remove")}
              onClick={() => void props.page.domainRemove(domain.domain)}
              tone="danger"
            />
          </span>
        </Show>
      ),
    },
  ]

  return (
    <OrganizationAdminState
      emptyDetail={messageTranslate("admin.organizations.domains.empty")}
      error={props.page.error()}
      onRetry={props.page.reload}
      reloading={props.page.reloading()}
      status={props.page.status()}
    >
      <OrganizationAdminNotice notice={props.page.notice()} refusal={props.page.actionErrorGet()} />
      <AuthenticatedSection
        actions={
          <Show when={props.canEdit}>
            <AuthenticatedButton
              icon={mdiPlus}
              onClick={() => props.screen.domainClaimOpenSet(true)}
              variant="filledBlue"
            >
              {messageTranslate("admin.configuration.claim")}
            </AuthenticatedButton>
          </Show>
        }
        description={messageTranslate("admin.configuration.domainsDescription")}
        title={messageTranslate("admin.configuration.domainsTitle")}
      >
        <Show
          when={props.page.domains().length > 0}
          fallback={
            <p class="m-0 px-4 py-3 text-sm text-muted-foreground">
              {messageTranslate("admin.organizations.domains.empty")}
            </p>
          }
        >
          <AuthenticatedDataTable
            bare
            caption={messageTranslate("admin.configuration.domainsTitle")}
            columns={columns}
            rowKey={(domain) => domain.domain}
            rows={props.page.domains()}
          />
          <Show when={props.page.domains().some((domain) => domain.verification !== undefined)}>
            <p class="m-0 border-t border-line-subtle px-4 py-2 text-xs text-muted-foreground">
              {messageTranslate("admin.organizations.domains.verificationRecord")}
            </p>
          </Show>

          <AuthenticatedPagination
            nextAvailable={props.page.nextPageAvailable()}
            onNext={props.page.nextPageOpen}
            onPrevious={props.page.previousPageOpen}
            previousAvailable={props.page.previousPageAvailable()}
          />
        </Show>
      </AuthenticatedSection>

      <Show when={props.canEdit}>
        <AuthenticatedDialog
          description={messageTranslate("admin.configuration.dialogDescription")}
          onOpenChange={props.screen.domainClaimOpenSet}
          open={props.screen.domainClaimOpen()}
          title={messageTranslate("admin.configuration.dialogTitle")}
        >
          <form class="grid gap-3" onSubmit={props.screen.domainClaimSubmit}>
            <div class="grid min-w-0 gap-1.5">
              <Label for="configuration-domain-claim">{messageTranslate("admin.configuration.domainName")}</Label>
              <AuthenticatedInput
                disabled={props.screen.domainClaimPending()}
                id="configuration-domain-claim"
                onInput={(event) => props.screen.form.claimDomain.set(event.currentTarget.value)}
                placeholder={messageTranslate("admin.organizations.domains.placeholder")}
                value={props.screen.form.claimDomain.get()}
              />
            </div>
            <label
              class="flex min-h-10 items-center gap-3 rounded-control border border-line-subtle px-3 py-2 text-sm font-medium"
              for="configuration-domain-claim-primary"
            >
              <input
                disabled={props.screen.domainClaimPending()}
                checked={props.screen.form.claimPrimary.get()}
                class="size-4 accent-[var(--accent)] disabled:opacity-50"
                id="configuration-domain-claim-primary"
                onChange={() => props.screen.form.claimPrimary.set(!props.screen.form.claimPrimary.get())}
                type="checkbox"
              />
              {messageTranslate("admin.configuration.primaryDomain")}
            </label>
            <Show when={props.screen.form.validationMessage.get()}>
              {(validationMessage) => <AuthenticatedNotice message={validationMessage()} tone="danger" />}
            </Show>
            <Show when={props.page.domainClaimError()}>
              {(error) => <AuthenticatedNotice message={error()} tone="danger" />}
            </Show>
            <div class="flex justify-end gap-2">
              <AuthenticatedButton
                disabled={props.screen.domainClaimPending()}
                onClick={() => props.screen.domainClaimOpenSet(false)}
                variant="outline"
              >
                {messageTranslate("common.cancel")}
              </AuthenticatedButton>
              <AuthenticatedButton
                disabled={props.screen.domainClaimPending() || props.page.pendingId() !== undefined}
                icon={mdiPlus}
                type="submit"
                variant="filledBlue"
              >
                {messageTranslate("admin.configuration.claim")}
              </AuthenticatedButton>
            </div>
          </form>
        </AuthenticatedDialog>
      </Show>
    </OrganizationAdminState>
  )
}
