import { mdiAutorenew } from "@adaptive-ds/mdi/mdiAutorenew.js"
import { mdiCancel } from "@adaptive-ds/mdi/mdiCancel.js"
import { mdiCheckCircle } from "@adaptive-ds/mdi/mdiCheckCircle.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiDelete } from "@adaptive-ds/mdi/mdiDelete.js"
import { useLocation } from "@solidjs/router"
import { Show } from "solid-js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedCopyableId } from "../../../ui/authenticated/AuthenticatedCopyableId.js"
import { AuthenticatedCopyReveal } from "../../../ui/authenticated/AuthenticatedCopyReveal.js"
import { AuthenticatedFieldList } from "../../../ui/authenticated/AuthenticatedFieldList.js"
import { AuthenticatedFormFooter } from "../../../ui/authenticated/AuthenticatedFormFooter.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { AuthenticatedTabs } from "../../../ui/authenticated/AuthenticatedTabs.js"
import { authenticatedTabHrefBuild } from "../../../ui/authenticated/authenticatedTabHrefBuild.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { OidcAdminClientFormFields } from "./OidcAdminClientFormFields.js"
import { OidcAdminNotice } from "./OidcAdminNotice.js"
import { OidcAdminRefusalNotice } from "./OidcAdminRefusalNotice.js"
import { OidcAdminSecretPanel } from "./OidcAdminSecretPanel.js"
import { OidcAdminStateBoundary } from "./OidcAdminStateBoundary.js"
import { OidcAdminUriList } from "./OidcAdminUriList.js"
import type { oidcAdminClientDetailViewStateCreate } from "./oidcAdminClientDetailViewStateCreate.js"
import { oidcAdminClientStatusTone } from "./oidcAdminClientStatusTone.js"

type DetailTab = "credentials" | "settings"

export function OidcAdminClientDetailView(props: {
  readonly state: ReturnType<typeof oidcAdminClientDetailViewStateCreate>
}) {
  const state = props.state
  const location = useLocation()
  const tab = (): DetailTab =>
    new URLSearchParams(location.search).get("tab") === "credentials" ? "credentials" : "settings"
  const tabHref = (value: DetailTab) =>
    authenticatedTabHrefBuild({
      defaultTab: "settings",
      pathname: location.pathname,
      search: location.search,
      tab: value,
    })
  const busy = () => state.page.pendingId() !== undefined
  return (
    <section aria-label={messageTranslate("admin.oidc.clients.detailTitle")} class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <OidcAdminStateBoundary
        emptyDetail={messageTranslate("admin.oidc.clients.empty")}
        error={state.page.error()}
        onRetry={state.page.reload}
        status={state.page.status()}
        reloading={state.page.reloading()}
      >
        <Show when={state.page.client()}>
          {(client) => (
            <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
              <AuthenticatedPageHeader
                actions={
                  <>
                    <Show when={client().status === "active"}>
                      <AuthenticatedIconButton
                        disabled={busy()}
                        icon={mdiCancel}
                        label={messageTranslate("admin.oidc.lifecycle.deactivate")}
                        onClick={() => void state.page.clientLifecycleSet(client().id, "inactive")}
                      />
                    </Show>
                    <Show when={client().status === "inactive"}>
                      <AuthenticatedIconButton
                        disabled={busy()}
                        icon={mdiCheckCircle}
                        label={messageTranslate("admin.oidc.lifecycle.activate")}
                        onClick={() => void state.page.clientLifecycleSet(client().id, "active")}
                      />
                    </Show>
                    <AuthenticatedIconButton
                      disabled={busy()}
                      icon={mdiDelete}
                      label={messageTranslate("admin.oidc.lifecycle.remove")}
                      onClick={() => void state.clientRemove(client().id)}
                      tone="danger"
                    />
                  </>
                }
                meta={
                  <>
                    <a class="text-muted-foreground hover:text-foreground" href="./">
                      {messageTranslate("admin.oidc.clients.backToClients")}
                    </a>
                    <AuthenticatedStatus
                      label={messageTranslate(`admin.oidc.clients.statusValue.${client().status}`)}
                      tone={oidcAdminClientStatusTone(client().status)}
                    />
                    <AuthenticatedStatus
                      label={
                        client().clientType === "public"
                          ? messageTranslate("admin.oidc.clients.typePublic")
                          : messageTranslate("admin.oidc.clients.typeConfidential")
                      }
                      tone="neutral"
                    />
                  </>
                }
                title={client().name}
              />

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

              <AuthenticatedFieldList
                class="rounded-panel border border-border-subtle bg-background px-4 py-3"
                fields={[
                  {
                    label: messageTranslate("admin.oidc.clients.identifier"),
                    value: (
                      <AuthenticatedCopyReveal>
                        <AuthenticatedCopyableId
                          full
                          label={messageTranslate("admin.oidc.clients.identifier")}
                          value={client().id}
                        />
                      </AuthenticatedCopyReveal>
                    ),
                    wide: true,
                  },
                  {
                    label: messageTranslate("admin.oidc.clients.project"),
                    value:
                      state.projects().find((item) => item.id === client().projectId)?.name ??
                      client().projectId ??
                      "—",
                  },
                  {
                    label: messageTranslate("admin.oidc.clients.application"),
                    value:
                      state.applications().find((item) => item.id === client().applicationId)?.name ??
                      client().applicationId ??
                      "—",
                  },
                  {
                    label: messageTranslate("admin.oidc.created"),
                    value: <AuthenticatedRelativeTime value={client().createdAt} />,
                  },
                  {
                    label: messageTranslate("admin.oidc.updated"),
                    value: <AuthenticatedRelativeTime value={client().updatedAt} />,
                  },
                  {
                    label: messageTranslate("admin.oidc.clients.redirectUris"),
                    value: <OidcAdminUriList uris={client().redirectUris} wrap />,
                    wide: true,
                  },
                ]}
              />

              <AuthenticatedTabs
                active={tab()}
                items={[
                  {
                    href: tabHref("settings"),
                    label: messageTranslate("admin.oidc.clients.settingsTitle"),
                    value: "settings",
                  },
                  {
                    href: tabHref("credentials"),
                    label: messageTranslate("admin.oidc.secret.credentialsLifecycle"),
                    value: "credentials",
                  },
                ]}
                label={messageTranslate("admin.oidc.clients.detailTitle")}
              />

              <Show when={tab() === "settings"}>
                <form class="grid min-w-0 gap-3" onSubmit={state.settingsSubmit}>
                  <h2 class="sr-only">{messageTranslate("admin.oidc.clients.settingsTitle")}</h2>
                  <OidcAdminClientFormFields
                    accessTokenLifetimeSeconds={state.accessTokenLifetimeSeconds}
                    accessTokenRoleAssertion={state.accessTokenRoleAssertion}
                    additionalOrigins={state.additionalOrigins}
                    applicationId={state.applicationId}
                    applications={state.applications}
                    applicationSelect={state.applicationSelect}
                    devMode={state.devMode}
                    grants={state.grants}
                    grantsSupported={state.grantsSupported}
                    grantToggle={state.grantToggle}
                    idPrefix="oidc-detail"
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
                  <AuthenticatedFormFooter>
                    <AuthenticatedButton disabled={busy()} icon={mdiContentSave} type="submit" variant="filledBlue">
                      {messageTranslate("common.save")}
                    </AuthenticatedButton>
                  </AuthenticatedFormFooter>
                </form>
              </Show>

              <Show when={tab() === "credentials"}>
                <section class="grid min-w-0 gap-3" aria-label={messageTranslate("admin.oidc.secret.title")}>
                  <h2 class="text-sm font-semibold">{messageTranslate("admin.oidc.secret.title")}</h2>
                  <Show
                    fallback={
                      <p class="text-sm text-muted-foreground">{messageTranslate("admin.oidc.secret.publicClient")}</p>
                    }
                    when={client().clientType === "confidential"}
                  >
                    <p class="text-sm text-muted-foreground">{messageTranslate("admin.oidc.secret.description")}</p>
                    <div class="flex min-w-0 items-center gap-2">
                      {/* The stored secret is unreadable, so only its redacted placeholder is presented. */}
                      <p
                        class="min-w-0 flex-1 truncate rounded-control border border-border-subtle bg-surface px-3 py-2 font-mono text-xs text-muted-foreground"
                        data-secret-redacted
                      >
                        {messageTranslate("admin.oidc.secret.redacted")}
                      </p>
                      <AuthenticatedIconButton
                        disabled={busy()}
                        icon={mdiAutorenew}
                        label={messageTranslate("admin.oidc.secret.rotate")}
                        onClick={() => void state.page.clientSecretRotate(client().id)}
                      />
                      <AuthenticatedIconButton
                        disabled={busy()}
                        icon={mdiCancel}
                        label={messageTranslate("admin.oidc.secret.revoke")}
                        onClick={() => void state.page.clientSecretRevoke(client().id)}
                        tone="danger"
                      />
                    </div>
                  </Show>
                </section>
              </Show>
            </div>
          )}
        </Show>
      </OidcAdminStateBoundary>
    </section>
  )
}
