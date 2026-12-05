import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiMagnify } from "@adaptive-ds/mdi/mdiMagnify.js"
import { mdiPlus } from "@adaptive-ds/mdi/mdiPlus.js"
import { For, Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#ui/table/Table.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedEmptyState } from "../../../ui/authenticated/AuthenticatedEmptyState.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPagination } from "../../../ui/authenticated/AuthenticatedPagination.js"
import { AuthenticatedRecordItem } from "../../../ui/authenticated/AuthenticatedRecordItem.js"
import { AuthenticatedRecordList } from "../../../ui/authenticated/AuthenticatedRecordList.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { AuthenticatedToolbar } from "../../../ui/authenticated/AuthenticatedToolbar.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { OidcClient } from "../public/oidcClientSchema.js"
import { OidcAdminClientFormFields } from "./OidcAdminClientFormFields.js"
import { OidcAdminNotice } from "./OidcAdminNotice.js"
import { OidcAdminSecretPanel } from "./OidcAdminSecretPanel.js"
import { OidcAdminStateBoundary } from "./OidcAdminStateBoundary.js"
import { OidcAdminUriList } from "./OidcAdminUriList.js"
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
  const consentLabel = (client: OidcClient) => {
    if (client.trusted) return messageTranslate("admin.oidc.clients.trusted")
    return client.requireConsent
      ? messageTranslate("admin.oidc.clients.consentRequired")
      : messageTranslate("admin.oidc.clients.consentSkipped")
  }
  const clientOpenButton = (client: OidcClient) => (
    <button
      class="text-start font-medium text-accent hover:underline"
      onClick={() => state.clientOpen(client.id)}
      type="button"
    >
      {client.name}
    </button>
  )

  return (
    <section aria-label={messageTranslate("admin.oidc.clients.title")} class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <header class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-baseline gap-3">
          <h1 class="text-lg font-semibold">{messageTranslate("admin.oidc.clients.title")}</h1>
          <span class="text-xs text-muted-foreground">
            {state.filteredClients().length} {messageTranslate("admin.redesign.onThisPage")}
          </span>
        </div>
        {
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
      </header>
      <AuthenticatedToolbar label={messageTranslate("admin.oidc.clients.title")}>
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
      </AuthenticatedToolbar>

      <OidcAdminNotice notice={state.page.notice()} />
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
            <AuthenticatedRecordList label={messageTranslate("admin.oidc.clients.title")}>
              <For each={state.filteredClients()}>
                {(client) => (
                  <AuthenticatedRecordItem
                    fields={[
                      { label: messageTranslate("admin.oidc.clients.type"), value: typeLabel(client) },
                      { label: messageTranslate("admin.oidc.clients.consent"), value: consentLabel(client) },
                      {
                        label: messageTranslate("admin.oidc.clients.redirectUris"),
                        value: <OidcAdminUriList uris={client.redirectUris} wrap />,
                        wide: true,
                      },
                      {
                        label: messageTranslate("admin.oidc.updated"),
                        value: <AuthenticatedRelativeTime value={client.updatedAt} />,
                      },
                    ]}
                    status={
                      <AuthenticatedStatus
                        label={messageTranslate(`admin.oidc.clients.statusValue.${client.status}`)}
                        tone={oidcAdminClientStatusTone(client.status)}
                      />
                    }
                    title={clientOpenButton(client)}
                  />
                )}
              </For>
            </AuthenticatedRecordList>

            <Table
              aria-label={messageTranslate("admin.oidc.clients.title")}
              class={authenticatedTableClasses.tableWide}
              tabindex={0}
            >
              <TableHeader class={authenticatedTableClasses.header}>
                <TableRow>
                  <TableHead class={authenticatedTableClasses.head}>
                    {messageTranslate("admin.oidc.clients.name")}
                  </TableHead>
                  <TableHead class={authenticatedTableClasses.head}>
                    {messageTranslate("admin.oidc.clients.type")}
                  </TableHead>
                  <TableHead class={authenticatedTableClasses.head}>
                    {messageTranslate("admin.oidc.clients.project")}
                  </TableHead>
                  <TableHead class={authenticatedTableClasses.head}>
                    {messageTranslate("admin.oidc.clients.redirectUris")}
                  </TableHead>
                  <TableHead class={authenticatedTableClasses.head}>{messageTranslate("admin.oidc.status")}</TableHead>
                  <TableHead class={authenticatedTableClasses.head}>{messageTranslate("admin.oidc.updated")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <For each={state.filteredClients()}>
                  {(client) => (
                    <TableRow class={authenticatedTableClasses.row}>
                      <TableCell class={authenticatedTableClasses.cell}>{clientOpenButton(client)}</TableCell>
                      <TableCell class={`${authenticatedTableClasses.cell} whitespace-nowrap`}>
                        {typeLabel(client)}
                      </TableCell>
                      {/* Long exact URIs stay on one line each and truncate, so rows never turn ragged. */}
                      <TableCell class={`${authenticatedTableClasses.cell} max-w-[26rem]`}>
                        {state.projects().find((project) => project.id === client.projectId)?.name ?? "—"}
                      </TableCell>
                      <TableCell class={`${authenticatedTableClasses.cell} max-w-[26rem]`}>
                        <OidcAdminUriList uris={client.redirectUris} />
                      </TableCell>
                      <TableCell class={authenticatedTableClasses.cell}>
                        <AuthenticatedStatus
                          label={messageTranslate(`admin.oidc.clients.statusValue.${client.status}`)}
                          tone={oidcAdminClientStatusTone(client.status)}
                        />
                      </TableCell>
                      <TableCell class={`${authenticatedTableClasses.cell} whitespace-nowrap tabular-nums`}>
                        <AuthenticatedRelativeTime value={client.updatedAt} />
                      </TableCell>
                    </TableRow>
                  )}
                </For>
              </TableBody>
            </Table>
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
