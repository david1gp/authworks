import { mdiApplicationOutline } from "@adaptive-ds/mdi/mdiApplicationOutline.js"
import { mdiCancel } from "@adaptive-ds/mdi/mdiCancel.js"
import { For, Show } from "solid-js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { localeDateFormat } from "../../../ui/i18n/model/localeDateFormat.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionErrorDetail } from "../../../ui/production/ProductionErrorDetail.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import type { OidcConsent } from "../../oidc/public/oidcConsentSchema.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountRoleList } from "./AccountRoleList.js"
import { AccountRow } from "./AccountRow.js"
import { AccountStateBoundary } from "./AccountStateBoundary.js"
import type { AccountAccessStatus } from "./accountAccessStatusSchema.js"
import { accountConsentsViewStateCreate } from "./accountConsentsViewStateCreate.js"

/** Application consents as dense rows: client, dates, granted scopes, and a trailing revoke icon button. */
export function AccountConsentsView(props: {
  readonly consents: readonly OidcConsent[]
  readonly error?: string
  readonly notice?: string
  readonly onRetry: () => void
  readonly onRevoke: (clientId: string) => void | Promise<void>
  readonly pendingId?: string
  /** A refused revoke, shown inline with its code and request id; the list stays. */
  readonly refusal?: ProductionErrorDetailValue
  readonly status: AccountAccessStatus
}) {
  const state = accountConsentsViewStateCreate({
    consents: () => props.consents,
    error: () => props.error,
    onRevoke: (clientId) => props.onRevoke(clientId),
    pendingId: () => props.pendingId,
    status: () => props.status,
  })
  return (
    <AccountPanel
      description={messageTranslate("account.access.consentDescription")}
      facts={[state.summaryValue()]}
      icon={mdiApplicationOutline}
      manageLabel={messageTranslate("account.tile.manage")}
      notice={
        <>
          <Show when={props.notice === "revoked"}>
            <AuthenticatedNotice class="mt-1.5" message={messageTranslate("account.access.consentRevoked")} />
          </Show>
          <Show when={props.refusal}>
            {(refusal) => <ProductionErrorDetail class="mt-1.5 justify-items-start" detail={refusal()} />}
          </Show>
        </>
      }
      title={messageTranslate("account.access.consentTitle")}
    >
      <AccountStateBoundary detail={state.boundary().detail} onRetry={props.onRetry} state={state.boundary().state}>
        <Show
          when={props.consents.length > 0}
          fallback={
            <p class="m-0 px-3 py-3 text-sm text-muted-foreground">{messageTranslate("account.access.consentEmpty")}</p>
          }
        >
          <ul
            aria-label={messageTranslate("account.access.consentTitle")}
            class="m-0 mt-1 list-none divide-y divide-border-subtle p-0"
          >
            <For each={props.consents}>
              {(consent) => (
                <AccountRow
                  actions={
                    <AuthenticatedIconButton
                      disabled={state.revokeDisabled(consent.clientId)}
                      icon={mdiCancel}
                      label={messageTranslate("common.revoke")}
                      onClick={() => void state.consentRevoke(consent.clientId)}
                      tone="danger"
                    />
                  }
                  badges={<AccountRoleList values={consent.scope} />}
                  class="items-start py-2"
                  icon={mdiApplicationOutline}
                  mono
                  subtitle={
                    <span class="tabular-nums">
                      {messageTranslate("account.access.created", {
                        date: localeDateFormat(consent.createdAt, { dateStyle: "medium" }),
                      })}
                      {" · "}
                      {messageTranslate("account.access.consentUpdated", {
                        date: localeDateFormat(consent.updatedAt, { dateStyle: "medium", timeStyle: "short" }),
                      })}
                    </span>
                  }
                  title={consent.clientId}
                />
              )}
            </For>
          </ul>
        </Show>
      </AccountStateBoundary>
    </AccountPanel>
  )
}
