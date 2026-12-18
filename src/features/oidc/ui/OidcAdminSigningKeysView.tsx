import { mdiAutorenew } from "@adaptive-ds/mdi/mdiAutorenew.js"
import { mdiKeyRemove } from "@adaptive-ds/mdi/mdiKeyRemove.js"
import { mdiPlus } from "@adaptive-ds/mdi/mdiPlus.js"
import { Show } from "solid-js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedCopyableId } from "../../../ui/authenticated/AuthenticatedCopyableId.js"
import { AuthenticatedCopyReveal } from "../../../ui/authenticated/AuthenticatedCopyReveal.js"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedPagination } from "../../../ui/authenticated/AuthenticatedPagination.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { OidcSigningKey } from "../public/oidcSigningKeySchema.js"
import { OidcAdminNotice } from "./OidcAdminNotice.js"
import { OidcAdminRefusalNotice } from "./OidcAdminRefusalNotice.js"
import { OidcAdminStateBoundary } from "./OidcAdminStateBoundary.js"
import type { OidcAdminPageState } from "./oidcAdminPageStateCreate.js"
import { oidcAdminSigningKeyStatusTone } from "./oidcAdminSigningKeyStatusTone.js"

/** Signing keys as a dense table: public key metadata only, with a guarded retire icon per active key. */
export function OidcAdminSigningKeysView(props: { readonly state: OidcAdminPageState }) {
  const state = props.state
  const columns = (): AuthenticatedDataTableColumn<OidcSigningKey>[] => [
    {
      // Key identifiers are long UUIDs, so the cell truncates and keeps the full value in its title.
      cell: (key) => (
        <AuthenticatedCopyReveal>
          <AuthenticatedCopyableId full label={messageTranslate("admin.oidc.keys.keyId")} value={key.publicJwk.kid} />
        </AuthenticatedCopyReveal>
      ),
      class: "max-w-[24rem]",
      header: messageTranslate("admin.oidc.keys.keyId"),
      key: "kid",
    },
    {
      cell: (key) => key.algorithm,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.oidc.keys.algorithm"),
      key: "alg",
    },
    {
      cell: (key) => (
        <AuthenticatedStatus
          label={messageTranslate(`admin.oidc.keys.statusValue.${key.status}`)}
          tone={oidcAdminSigningKeyStatusTone(key.status)}
        />
      ),
      header: messageTranslate("admin.oidc.status"),
      key: "status",
    },
    {
      cell: (key) => <AuthenticatedRelativeTime value={key.createdAt} />,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.oidc.created"),
      key: "created",
    },
    {
      cell: (key) => <AuthenticatedRelativeTime value={key.expiresAt} />,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.oidc.keys.expires"),
      key: "expires",
    },
    {
      cell: (key) => <AuthenticatedRelativeTime fallback="—" value={key.retiredAt} />,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.oidc.keys.retiredAt"),
      key: "retired",
    },
    {
      align: "end",
      cell: (key) => (
        <Show when={key.status === "active"}>
          <AuthenticatedIconButton
            disabled={state.pendingId() !== undefined}
            icon={mdiKeyRemove}
            label={messageTranslate("admin.oidc.keys.retire")}
            onClick={() => void state.signingKeyRetire(key.id)}
            tone="danger"
          />
        </Show>
      ),
      class: "w-0 whitespace-nowrap",
      header: messageTranslate("admin.redesign.actions"),
      key: "actions",
    },
  ]

  return (
    <section aria-label={messageTranslate("admin.oidc.keys.title")} class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <AuthenticatedPageHeader
        actions={
          <>
            <AuthenticatedButton
              disabled={state.pendingId() !== undefined}
              icon={mdiPlus}
              onClick={() => void state.signingKeyCreate()}
              variant="outline"
            >
              {messageTranslate("admin.oidc.keys.create")}
            </AuthenticatedButton>
            <AuthenticatedButton
              disabled={state.pendingId() !== undefined}
              icon={mdiAutorenew}
              onClick={() => void state.signingKeyRotate()}
              variant="filledBlue"
            >
              {messageTranslate("admin.oidc.keys.rotate")}
            </AuthenticatedButton>
          </>
        }
        meta={
          <span>
            {state.signingKeys().length} {messageTranslate("admin.redesign.onThisPage")}
          </span>
        }
        title={messageTranslate("admin.oidc.keys.title")}
      />

      <p class="m-0 text-xs text-muted-foreground">{messageTranslate("admin.oidc.keys.privateNotice")}</p>

      <OidcAdminNotice notice={state.notice()} />
      <Show when={state.actionErrorGet()}>{(detail) => <OidcAdminRefusalNotice detail={detail()} />}</Show>

      <OidcAdminStateBoundary
        emptyDetail={messageTranslate("admin.oidc.keys.empty")}
        error={state.error()}
        onRetry={state.reload}
        status={state.status()}
        reloading={state.reloading()}
      >
        <AuthenticatedSection>
          <AuthenticatedDataTable
            bare
            caption={messageTranslate("admin.oidc.keys.title")}
            columns={columns()}
            rowKey={(key) => key.id}
            rows={state.signingKeys()}
          />
          <AuthenticatedPagination
            nextAvailable={state.hasNextPage()}
            onNext={state.pageNext}
            onPrevious={state.pagePrevious}
            previousAvailable={state.hasPreviousPage()}
          />
        </AuthenticatedSection>
      </OidcAdminStateBoundary>
    </section>
  )
}
