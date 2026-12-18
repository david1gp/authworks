import { mdiAccountGroupOutline } from "@adaptive-ds/mdi/mdiAccountGroupOutline.js"
import { mdiApplicationOutline } from "@adaptive-ds/mdi/mdiApplicationOutline.js"
import { mdiCheckDecagramOutline } from "@adaptive-ds/mdi/mdiCheckDecagramOutline.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiDomain } from "@adaptive-ds/mdi/mdiDomain.js"
import { mdiFileDocumentOutline } from "@adaptive-ds/mdi/mdiFileDocumentOutline.js"
import { mdiKeyChain } from "@adaptive-ds/mdi/mdiKeyChain.js"
import { mdiPencilOutline } from "@adaptive-ds/mdi/mdiPencilOutline.js"
import { mdiShieldAccountOutline } from "@adaptive-ds/mdi/mdiShieldAccountOutline.js"
import { mdiTuneVariant } from "@adaptive-ds/mdi/mdiTuneVariant.js"
import { useLocation, useNavigate } from "@solidjs/router"
import { For, Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedCardGrid } from "../../../ui/authenticated/AuthenticatedCardGrid.js"
import { AuthenticatedChip } from "../../../ui/authenticated/AuthenticatedChip.js"
import { AuthenticatedCopyableId } from "../../../ui/authenticated/AuthenticatedCopyableId.js"
import { AuthenticatedCopyReveal } from "../../../ui/authenticated/AuthenticatedCopyReveal.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedFieldList } from "../../../ui/authenticated/AuthenticatedFieldList.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedLinkCard } from "../../../ui/authenticated/AuthenticatedLinkCard.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedSelect } from "../../../ui/authenticated/AuthenticatedSelect.js"
import { AuthenticatedStatTile } from "../../../ui/authenticated/AuthenticatedStatTile.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionErrorDetail } from "../../../ui/production/ProductionErrorDetail.js"
import { ProductionReloadRegion } from "../../../ui/production/ProductionReloadRegion.js"
import { ProductionStatePanel } from "../../../ui/production/ProductionStatePanel.js"
import { AdminEventTable } from "./AdminEventTable.js"
import type { adminPageStateCreate } from "./adminPageStateCreate.js"
import { adminRealmQueryParse } from "./adminRealmQuerySchema.js"
import { adminViewStatusPanelState } from "./adminViewStatusPanelState.js"
import { adminWhatsappViewStateCreate } from "./adminWhatsappViewStateCreate.js"

const dialogQuerySet = (
  pathname: string,
  search: string,
  navigate: (href: string, options?: { replace?: boolean }) => void,
  dialog: "edit-realm" | undefined,
) => {
  const params = new URLSearchParams(search)
  if (dialog === undefined) params.delete("dialog")
  else params.set("dialog", dialog)
  const encoded = params.toString()
  navigate(`${pathname}${encoded.length === 0 ? "" : `?${encoded}`}`, { replace: true })
}

/** Merged realm overview and settings: identity header, editable settings, and explore links. */
export function AdminRealmView(props: {
  readonly administratorsHref: string
  readonly basePath: string
  readonly state: ReturnType<typeof adminPageStateCreate>
  readonly usersHref: string
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const whatsapp = adminWhatsappViewStateCreate({ usage: () => props.state.whatsappUsage() })
  const dialogOpenSet = (dialog: "edit-realm" | undefined) =>
    dialogQuerySet(location.pathname, location.search, navigate, dialog)
  const dialogOpen = () => adminRealmQueryParse(location.search).dialog === "edit-realm"
  const realmStatusValue = {
    get: (): string => props.state.realmStatus.get(),
    set: (value: string) => props.state.realmStatus.set(value === "disabled" ? "disabled" : "active"),
  }

  return (
    <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <Show when={props.state.notice()}>{(notice) => <AuthenticatedNotice message={notice()} />}</Show>

      <Show when={props.state.status() === "permission-denied" && props.state.realm()}>
        <AuthenticatedNotice message={messageTranslate("admin.realm.permissionDenied")} tone="danger" />
      </Show>

      <Show
        when={props.state.status() === "ready" || (props.state.status() === "permission-denied" && props.state.realm())}
        fallback={
          <ProductionStatePanel
            detail={
              props.state.status() === "permission-denied"
                ? messageTranslate("admin.realm.permissionDenied")
                : props.state.error()
            }
            onRetry={props.state.status() === "error" ? props.state.reload : undefined}
            state={adminViewStatusPanelState(props.state.status())}
            title={props.state.status() === "expired" ? messageTranslate("admin.session.expired") : undefined}
          />
        }
      >
        <ProductionReloadRegion reloading={props.state.reloading()}>
          <Show when={props.state.realm()}>
            {(realm) => (
              <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
                <AuthenticatedPageHeader
                  actions={
                    props.state.status() !== "permission-denied" ? (
                      <AuthenticatedButton
                        icon={mdiPencilOutline}
                        onClick={() => dialogOpenSet("edit-realm")}
                        variant="outline"
                      >
                        {messageTranslate("admin.realm.edit")}
                      </AuthenticatedButton>
                    ) : undefined
                  }
                  meta={
                    <>
                      <AuthenticatedStatus
                        label={
                          realm().status === "active"
                            ? messageTranslate("admin.realm.statusActive")
                            : messageTranslate("admin.realm.statusDisabled")
                        }
                        tone={realm().status === "active" ? "success" : "danger"}
                      />
                      <span>{realm().domain}</span>
                    </>
                  }
                  title={realm().name}
                />

                <AuthenticatedFieldList
                  class="rounded-panel border border-border-subtle bg-background px-4 py-3"
                  fields={[
                    {
                      label: messageTranslate("admin.realm.identifier"),
                      value: (
                        <AuthenticatedCopyReveal>
                          <AuthenticatedCopyableId
                            full
                            label={messageTranslate("admin.realm.identifier")}
                            value={realm().id}
                          />
                        </AuthenticatedCopyReveal>
                      ),
                    },
                    { label: messageTranslate("admin.realm.primaryDomain"), value: realm().domain },
                    {
                      label: messageTranslate("admin.realm.domains"),
                      value: (
                        <span class="flex flex-wrap items-center gap-1">
                          <For each={realm().domains}>{(domain) => <AuthenticatedChip label={domain} />}</For>
                        </span>
                      ),
                      wide: true,
                    },
                  ]}
                />

                <Show when={props.state.realmSummary()}>
                  {(summary) => (
                    <AuthenticatedCardGrid label={messageTranslate("admin.realm.identityTitle")} size="stat">
                      <AuthenticatedStatTile
                        label={messageTranslate("shell.nav.organizations")}
                        value={summary().organizations}
                      />
                      <AuthenticatedStatTile
                        label={messageTranslate("shell.nav.users")}
                        value={summary().users}
                        href={props.usersHref}
                      />
                      <AuthenticatedStatTile
                        label={messageTranslate("shell.nav.realmAdministrators")}
                        value={summary().realmAdministrators}
                      />
                      <AuthenticatedStatTile
                        label={messageTranslate("shell.nav.oidcClients")}
                        value={summary().oidcClients}
                      />
                      <AuthenticatedStatTile
                        label={messageTranslate("admin.redesign.activeSessions")}
                        value={summary().activeSessions}
                        href={`${props.basePath}/sessions`}
                      />
                      <AuthenticatedStatTile
                        label={messageTranslate("admin.redesign.events24H")}
                        value={summary().auditEvents24h}
                        href={`${props.basePath}/events`}
                      />
                      <Show when={props.state.whatsappUsage()}>
                        <AuthenticatedStatTile
                          label={messageTranslate("shell.nav.whatsapp")}
                          value={props.state.whatsappUsage()?.totals.sentLastDay ?? 0}
                          hint={whatsapp.remainingHint()}
                          href={`${props.basePath}/whatsapp`}
                        />
                      </Show>
                    </AuthenticatedCardGrid>
                  )}
                </Show>

                <AuthenticatedCardGrid
                  class="items-stretch [&>*]:min-w-[min(100%,220px)] [&>*]:flex-[1_1_220px]"
                  label={messageTranslate("admin.realm.exploreTitle")}
                >
                  <AuthenticatedLinkCard
                    description={messageTranslate("admin.realm.explore.organizationsDescription")}
                    href={`${props.basePath}/organizations`}
                    icon={mdiDomain}
                    title={messageTranslate("shell.nav.organizations")}
                  />
                  <AuthenticatedLinkCard
                    description={messageTranslate("admin.realm.explore.administratorsDescription")}
                    href={props.administratorsHref}
                    icon={mdiShieldAccountOutline}
                    title={messageTranslate("shell.nav.realmAdministrators")}
                  />
                  <AuthenticatedLinkCard
                    description={messageTranslate("admin.organizations.policy.description")}
                    href={`${props.basePath}/login-policy`}
                    icon={mdiTuneVariant}
                    title={messageTranslate("shell.nav.loginPolicy")}
                  />
                  <AuthenticatedLinkCard
                    description={messageTranslate("admin.realm.explore.oidcClientsDescription")}
                    href={`${props.basePath}/oidc-clients`}
                    icon={mdiApplicationOutline}
                    title={messageTranslate("shell.nav.oidcClients")}
                  />
                  <AuthenticatedLinkCard
                    description={messageTranslate("admin.oidc.keys.privateNotice")}
                    href={`${props.basePath}/signing-keys`}
                    icon={mdiKeyChain}
                    title={messageTranslate("shell.nav.signingKeys")}
                  />
                  <AuthenticatedLinkCard
                    description={messageTranslate("admin.oidc.consents.description")}
                    href={`${props.basePath}/oidc-consents`}
                    icon={mdiCheckDecagramOutline}
                    title={messageTranslate("shell.nav.applicationConsents")}
                  />
                  <AuthenticatedLinkCard
                    description={messageTranslate("admin.oidc.documents.discoveryDescription")}
                    href={`${props.basePath}/protocol-documents`}
                    icon={mdiFileDocumentOutline}
                    title={messageTranslate("shell.nav.protocolDocuments")}
                  />
                </AuthenticatedCardGrid>

                <AuthenticatedSection
                  title={messageTranslate("admin.redesign.recentAuditEvents")}
                  actions={
                    <a class="text-xs font-medium text-accent hover:underline" href={`${props.basePath}/events`}>
                      {messageTranslate("admin.redesign.viewAll")}
                    </a>
                  }
                >
                  <Show
                    when={props.state.events().length > 0}
                    fallback={
                      <p class="px-4 py-3 text-xs text-muted-foreground">
                        {messageTranslate("admin.redesign.noRecentAuditEvents")}
                      </p>
                    }
                  >
                    <AdminEventTable bare state={props.state} />
                  </Show>
                </AuthenticatedSection>

                <Show when={props.state.status() !== "permission-denied"}>
                  <AuthenticatedDialog
                    description={messageTranslate("admin.realm.editDescription")}
                    onOpenChange={(next) => {
                      if (!next) dialogOpenSet(undefined)
                    }}
                    open={dialogOpen()}
                    title={messageTranslate("admin.realm.editTitle")}
                  >
                    <form class="grid gap-4" onSubmit={props.state.realmSave}>
                      <div class="grid gap-1.5">
                        <Label class="text-sm font-medium" for="admin-realm-name">
                          {messageTranslate("admin.realm.name")}
                        </Label>
                        <AuthenticatedInput
                          id="admin-realm-name"
                          maxlength={128}
                          onInput={(event) => props.state.realmName.set(event.currentTarget.value)}
                          value={props.state.realmName.get()}
                        />
                      </div>
                      <div class="grid gap-1.5">
                        <Label class="text-sm font-medium" for="admin-realm-status">
                          {messageTranslate("admin.realm.status")}
                        </Label>
                        <AuthenticatedSelect
                          getOptions={() => ["active", "disabled"]}
                          id="admin-realm-status"
                          valueSignal={realmStatusValue}
                          valueText={(value) =>
                            value === "disabled"
                              ? messageTranslate("admin.realm.statusDisabled")
                              : messageTranslate("admin.realm.statusActive")
                          }
                        />
                      </div>
                      <div class="grid gap-1.5">
                        <Label class="text-sm font-medium" for="admin-realm-domains">
                          {messageTranslate("admin.realm.domains")}
                        </Label>
                        <AuthenticatedInput
                          id="admin-realm-domains"
                          onInput={(event) => props.state.realmDomains.set(event.currentTarget.value)}
                          value={props.state.realmDomains.get()}
                        />
                        <p class="text-xs text-muted-foreground">{messageTranslate("admin.realm.domainsHint")}</p>
                      </div>
                      <Show when={props.state.validationMessage()}>
                        {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
                      </Show>
                      <Show when={props.state.formRefusal()}>
                        {(refusal) => <ProductionErrorDetail detail={refusal()} />}
                      </Show>
                      <div class="flex justify-end gap-2">
                        <AuthenticatedButton icon={mdiContentSave} type="submit" variant="filledBlue">
                          {messageTranslate("common.save")}
                        </AuthenticatedButton>
                      </div>
                    </form>
                  </AuthenticatedDialog>
                </Show>
              </div>
            )}
          </Show>
        </ProductionReloadRegion>
      </Show>
    </div>
  )
}
