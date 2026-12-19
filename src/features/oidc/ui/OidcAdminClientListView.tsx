import { mdiChevronRight } from "@adaptive-ds/mdi/mdiChevronRight.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiMagnify } from "@adaptive-ds/mdi/mdiMagnify.js"
import { mdiPlus } from "@adaptive-ds/mdi/mdiPlus.js"
import { Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedEmptyState } from "../../../ui/authenticated/AuthenticatedEmptyState.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedPageToolbar } from "../../../ui/authenticated/AuthenticatedPageToolbar.js"
import { AuthenticatedPagination } from "../../../ui/authenticated/AuthenticatedPagination.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { OidcClient } from "../public/oidcClientSchema.js"
import { OidcAdminClientFormFields } from "./OidcAdminClientFormFields.js"
import { OidcAdminNotice } from "./OidcAdminNotice.js"
import { OidcAdminRefusalNotice } from "./OidcAdminRefusalNotice.js"
import { OidcAdminSecretPanel } from "./OidcAdminSecretPanel.js"
import { OidcAdminStateBoundary } from "./OidcAdminStateBoundary.js"
import type { oidcAdminClientListViewStateCreate } from "./oidcAdminClientListViewStateCreate.js"
import { oidcAdminClientStatusTone } from "./oidcAdminClientStatusTone.js"

export function OidcAdminClientListView(props: {
  readonly state: ReturnType<typeof oidcAdminClientListViewStateCreate>
}) {
  const state = props.state
  const typeLabel = (client: OidcClient) =>
    client.clientType === "public"
      ? messageTranslate("admin.oidc.clients.typePublic")
      : messageTranslate("admin.oidc.clients.typeConfidential")
  const columns = (): AuthenticatedDataTableColumn<OidcClient>[] => [
    {
      cell: (client) => (
        <a
          class="block truncate font-medium text-foreground hover:text-accent hover:underline"
          href={state.clientHref(client.id)}
        >
          {client.name}
        </a>
      ),
      header: messageTranslate("admin.oidc.clients.name"),
      key: "name",
    },
    { cell: typeLabel, class: "whitespace-nowrap", header: messageTranslate("admin.oidc.clients.type"), key: "type" },
    {
      cell: (client) => state.projects().find((project) => project.id === client.projectId)?.name ?? "—",
      header: messageTranslate("admin.oidc.clients.project"),
      key: "project",
    },
    {
      // Long exact URIs stay on one truncated line; the remaining ones collapse into a count with the full list as tooltip.
      cell: (client) => (
        <span class="flex min-w-0 items-center gap-2" title={client.redirectUris.join("\n")}>
          <span class="min-w-0 truncate font-mono text-xs text-muted-foreground">{client.redirectUris[0]}</span>
          <Show when={client.redirectUris.length > 1}>
            <span class="shrink-0 rounded-sm bg-hover px-1.5 text-xs tabular-nums text-muted-foreground">
              +{client.redirectUris.length - 1}
            </span>
          </Show>
        </span>
      ),
      class: "max-w-[24rem]",
      header: messageTranslate("admin.oidc.clients.redirectUris"),
      key: "redirect-uris",
    },
    {
      cell: (client) => (
        <AuthenticatedStatus
          label={messageTranslate(`admin.oidc.clients.statusValue.${client.status}`)}
          tone={oidcAdminClientStatusTone(client.status)}
        />
      ),
      header: messageTranslate("admin.oidc.status"),
      key: "status",
    },
    {
      cell: (client) => <AuthenticatedRelativeTime value={client.updatedAt} />,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.oidc.updated"),
      key: "updated",
    },
    {
      align: "end",
      cell: (client) => (
        <AuthenticatedIconButton
          href={state.clientHref(client.id)}
          icon={mdiChevronRight}
          label={`${messageTranslate("admin.oidc.clients.detailTitle")}: ${client.name}`}
        />
      ),
      class: "w-0 whitespace-nowrap",
      header: messageTranslate("admin.redesign.actions"),
      key: "actions",
    },
  ]

  return (
    <section aria-label={messageTranslate("admin.oidc.clients.title")} class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <AuthenticatedPageHeader
        meta={
          <span>
            {state.filteredClients().length} {messageTranslate("admin.redesign.onThisPage")}
          </span>
        }
        title={messageTranslate("admin.oidc.clients.title")}
        actions={
          <AuthenticatedDialog
            description={messageTranslate("admin.oidc.clients.createDescription")}
            onOpenChange={state.createOpenSet}
            open={state.createOpen()}
            title={messageTranslate("admin.oidc.clients.create")}
            triggerLabel={messageTranslate("admin.oidc.clients.create")}
            triggerIcon={mdiPlus}
            variant="filledBlue"
          >
            <form class="grid max-w-3xl gap-4" onSubmit={state.createSubmit}>
              <OidcAdminClientFormFields
                accessTokenLifetimeSeconds={state.accessTokenLifetimeSeconds}
                accessTokenRoleAssertion={state.accessTokenRoleAssertion}
                additionalOrigins={state.additionalOrigins}
                applicationId={state.applicationId}
                applications={state.applications}
                applicationSelect={state.applicationSelect}
                clientType={state.clientType}
                devMode={state.devMode}
                grants={state.grants}
                grantsSupported={state.grantsSupported}
                grantToggle={state.grantToggle}
                idPrefix="oidc-client"
                idTokenLifetimeSeconds={state.idTokenLifetimeSeconds}
                idTokenRoleAssertion={state.idTokenRoleAssertion}
                idTokenUserinfoAssertion={state.idTokenUserinfoAssertion}
                name={state.name}
                postLogoutRedirectUris={state.postLogoutRedirectUris}
                projectId={state.projectId}
                projects={state.projects}
                projectSelect={state.projectSelect}
                redirectUris={state.redirectUris}
                refreshTokenAbsoluteLifetimeSeconds={state.refreshTokenAbsoluteLifetimeSeconds}
                refreshTokenIdleLifetimeSeconds={state.refreshTokenIdleLifetimeSeconds}
                requireConsent={state.requireConsent}
                responseToggle={state.responseToggle}
                responses={state.responses}
                responsesSupported={state.responsesSupported}
                scopeToggle={state.scopeToggle}
                scopes={state.scopes}
                scopesSupported={state.scopesSupported}
                trusted={state.trusted}
              />
              <Show when={state.page.dialogErrorGet()}>{(detail) => <OidcAdminRefusalNotice detail={detail()} />}</Show>
              <Show when={state.formError()}>
                {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
              </Show>
              <div class="flex justify-end gap-2">
                <AuthenticatedButton
                  disabled={state.page.pendingId() !== undefined}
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
      <AuthenticatedPageToolbar label={messageTranslate("admin.oidc.clients.title")}>
        <Label class="sr-only" for="oidc-client-search">
          {messageTranslate("admin.oidc.clients.search")}
        </Label>
        <AuthenticatedInput
          class="w-full sm:max-w-xs"
          id="oidc-client-search"
          onInput={(event) => state.searchSet(event.currentTarget.value)}
          placeholder={messageTranslate("admin.oidc.clients.search")}
          value={state.search()}
        />
      </AuthenticatedPageToolbar>

      <OidcAdminNotice notice={state.page.notice()} />
      <Show when={state.page.actionErrorGet()}>{(detail) => <OidcAdminRefusalNotice detail={detail()} />}</Show>
      <Show when={state.page.issuedSecret()}>
        {(issued) => (
          <OidcAdminSecretPanel
            clientName={issued().clientName}
            kind={issued().kind}
            onAcknowledge={state.page.issuedSecretAcknowledge}
            secret={issued().secret}
          />
        )}
      </Show>

      <OidcAdminStateBoundary
        emptyDetail={messageTranslate("admin.oidc.clients.empty")}
        error={state.page.error()}
        onRetry={state.page.reload}
        status={state.page.status()}
        reloading={state.page.reloading()}
      >
        <AuthenticatedSection>
          {/* A search with no matches shows the empty state instead of a header-only table. */}
          <Show
            fallback={
              <AuthenticatedEmptyState
                description={messageTranslate("admin.oidc.clients.emptySearch")}
                icon={mdiMagnify}
                title={messageTranslate("admin.oidc.clients.search")}
              />
            }
            when={state.filteredClients().length > 0}
          >
            <AuthenticatedDataTable
              bare
              caption={messageTranslate("admin.oidc.clients.title")}
              columns={columns()}
              rowKey={(client) => client.id}
              rows={state.filteredClients()}
            />
          </Show>

          <AuthenticatedPagination
            nextAvailable={state.page.hasNextPage()}
            onNext={state.page.pageNext}
            onPrevious={state.page.pagePrevious}
            previousAvailable={state.page.hasPreviousPage()}
          />
        </AuthenticatedSection>
      </OidcAdminStateBoundary>
    </section>
  )
}
