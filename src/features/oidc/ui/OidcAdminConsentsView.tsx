import { mdiCancel } from "@adaptive-ds/mdi/mdiCancel.js"
import { Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedPageToolbar } from "../../../ui/authenticated/AuthenticatedPageToolbar.js"
import { AuthenticatedPagination } from "../../../ui/authenticated/AuthenticatedPagination.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedSelect } from "../../../ui/authenticated/AuthenticatedSelect.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { OidcConsent } from "../public/oidcConsentSchema.js"
import { OidcAdminNotice } from "./OidcAdminNotice.js"
import { OidcAdminRefusalNotice } from "./OidcAdminRefusalNotice.js"
import { OidcAdminScopeList } from "./OidcAdminScopeList.js"
import { OidcAdminStateBoundary } from "./OidcAdminStateBoundary.js"
import type { oidcAdminConsentsViewStateCreate } from "./oidcAdminConsentsViewStateCreate.js"

/** Approved applications of one person as a dense table with a guarded revoke icon per consent. */
export function OidcAdminConsentsView(props: { readonly state: ReturnType<typeof oidcAdminConsentsViewStateCreate> }) {
  const state = props.state
  const columns = (): AuthenticatedDataTableColumn<OidcConsent>[] => [
    {
      cell: (consent) => <span class="font-medium">{state.page.clientName(consent.clientId)}</span>,
      header: messageTranslate("admin.oidc.consents.client"),
      key: "client",
    },
    {
      cell: (consent) => <OidcAdminScopeList scopes={consent.scope} />,
      header: messageTranslate("admin.oidc.clients.scopes"),
      key: "scopes",
    },
    {
      cell: (consent) => <AuthenticatedRelativeTime value={consent.createdAt} />,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.oidc.consents.granted"),
      key: "granted",
    },
    {
      align: "end",
      cell: (consent) => (
        <AuthenticatedIconButton
          disabled={state.page.pendingId() !== undefined}
          icon={mdiCancel}
          label={messageTranslate("common.revoke")}
          onClick={() => state.consentRevoke(consent.clientId)}
          tone="danger"
        />
      ),
      class: "w-0 whitespace-nowrap",
      header: messageTranslate("admin.redesign.actions"),
      key: "actions",
    },
  ]

  return (
    <section aria-label={messageTranslate("admin.oidc.consents.title")} class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <AuthenticatedPageHeader
        meta={
          <span>
            {state.page.consents().length} {messageTranslate("admin.redesign.onThisPage")}
          </span>
        }
        title={messageTranslate("admin.oidc.consents.title")}
      />
      <AuthenticatedPageToolbar label={messageTranslate("admin.oidc.consents.title")}>
        <Label class="sr-only" for="oidc-consent-user-search">
          {messageTranslate("admin.oidc.consents.searchUsers")}
        </Label>
        <AuthenticatedInput
          class="w-full sm:w-64"
          id="oidc-consent-user-search"
          onInput={(event) => state.userSearchSet(event.currentTarget.value)}
          placeholder={messageTranslate("admin.oidc.consents.searchUsers")}
          value={state.userSearch()}
        />
        <Label class="text-xs font-medium text-muted-foreground" for="oidc-consent-user">
          {messageTranslate("admin.oidc.consents.user")}
        </Label>
        <div class="w-full sm:w-64">
          <AuthenticatedSelect
            getOptions={() => state.page.users().map((user) => user.id)}
            id="oidc-consent-user"
            valueSignal={state.userIdSignal}
            valueText={(userId) => state.page.userLabel(userId)}
          />
        </div>
        <AuthenticatedPagination
          nextAvailable={state.userHasNextPage()}
          onNext={state.userPageNext}
          onPrevious={state.userPagePrevious}
          previousAvailable={state.userHasPreviousPage()}
        />
      </AuthenticatedPageToolbar>

      <OidcAdminNotice notice={state.page.notice()} />
      <Show when={state.page.actionErrorGet()}>{(detail) => <OidcAdminRefusalNotice detail={detail()} />}</Show>

      <OidcAdminStateBoundary
        emptyDetail={messageTranslate("admin.oidc.consents.empty")}
        error={state.page.error()}
        onRetry={state.page.reload}
        status={state.page.status()}
        reloading={state.page.reloading()}
      >
        <AuthenticatedSection>
          <AuthenticatedDataTable
            bare
            caption={messageTranslate("admin.oidc.consents.title")}
            columns={columns()}
            rowKey={(consent) => consent.clientId}
            rows={state.page.consents()}
          />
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
