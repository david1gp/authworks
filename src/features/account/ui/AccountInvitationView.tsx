import { mdiCheck } from "@adaptive-ds/mdi/mdiCheck.js"
import { mdiClose } from "@adaptive-ds/mdi/mdiClose.js"
import { Show } from "solid-js"
import { AuthenticatedAvatar } from "../../../ui/authenticated/AuthenticatedAvatar.js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedFieldList } from "../../../ui/authenticated/AuthenticatedFieldList.js"
import { localeDateFormat } from "../../../ui/i18n/model/localeDateFormat.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionErrorDetail } from "../../../ui/production/ProductionErrorDetail.js"
import { ProductionStatePanel } from "../../../ui/production/ProductionStatePanel.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import type { OrganizationInvitationMeInspectResponse } from "../../organizations/public/organizationInvitationMeInspectResponseSchema.js"
import { AccountRoleList } from "./AccountRoleList.js"
import { AccountStateBoundary } from "./AccountStateBoundary.js"
import type { AccountAccessStatus } from "./accountAccessStatusSchema.js"
import { accountInvitationViewStateCreate } from "./accountInvitationViewStateCreate.js"

export function AccountInvitationView(props: {
  readonly error?: string
  readonly invitation?: OrganizationInvitationMeInspectResponse["invitation"]
  readonly onAccept: () => void
  readonly onDecline: () => void
  readonly onRetry: () => void
  readonly organizationsHref?: string
  readonly pendingId?: string
  /** A refused accept or decline, shown inline with its code and request id; the invitation stays. */
  readonly refusal?: ProductionErrorDetailValue
  readonly status: AccountAccessStatus
}) {
  const state = accountInvitationViewStateCreate({
    error: () => props.error,
    organizationsHref: () => props.organizationsHref,
    status: () => props.status,
  })
  return (
    <div class="mx-auto grid w-full min-w-0 max-w-lg gap-3 pt-2 sm:pt-6">
      <Show
        when={props.status !== "accepted" && props.status !== "declined"}
        fallback={
          <ProductionStatePanel
            detail={messageTranslate(
              props.status === "accepted" ? "account.access.acceptedDetail" : "account.access.declinedDetail",
            )}
            state="empty"
            title={messageTranslate(
              props.status === "accepted" ? "account.access.accepted" : "account.access.declined",
            )}
          />
        }
      >
        <section aria-label={messageTranslate("shell.nav.invitations")} class="grid min-w-0 gap-3 [&>*]:min-w-0">
          <AccountStateBoundary
            detail={state.boundary().detail}
            onRetry={props.onRetry}
            state={
              props.invitation === undefined && state.boundary().state === "ready" ? "loading" : state.boundary().state
            }
            title={state.boundary().title}
          >
            <Show when={props.invitation}>
              {(invitation) => (
                <div class="overflow-hidden rounded-panel border border-border-subtle bg-background">
                  <div class="flex min-w-0 items-center gap-3 border-b border-border-subtle px-4 py-3">
                    <AuthenticatedAvatar
                      name={invitation().organizationName ?? invitation().organizationId}
                      size="lg"
                    />
                    <div class="min-w-0">
                      <h2 class="m-0 truncate text-base font-semibold">
                        {invitation().organizationName ?? invitation().organizationId}
                      </h2>
                      <p class="m-0 text-sm text-muted-foreground">
                        {messageTranslate("account.access.invitationDescription")}
                      </p>
                    </div>
                  </div>
                  <div class="px-4 py-3">
                    <AuthenticatedFieldList
                      fields={[
                        { label: messageTranslate("account.access.email"), value: invitation().email, wide: true },
                        {
                          label: messageTranslate("account.access.membership"),
                          value: <AccountRoleList values={invitation().roles} />,
                        },
                        {
                          label: messageTranslate("admin.organizations.invitations.expires"),
                          value: localeDateFormat(invitation().expiresAt, { dateStyle: "long", timeStyle: "short" }),
                        },
                      ]}
                    />
                  </div>
                  <div class="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle bg-surface px-4 py-3">
                    <AuthenticatedButton
                      disabled={props.pendingId !== undefined}
                      icon={mdiClose}
                      onClick={props.onDecline}
                      variant="outline"
                    >
                      {messageTranslate("common.decline")}
                    </AuthenticatedButton>
                    <AuthenticatedButton
                      disabled={props.pendingId !== undefined}
                      icon={mdiCheck}
                      onClick={props.onAccept}
                    >
                      {messageTranslate("account.access.invitationAccept")}
                    </AuthenticatedButton>
                  </div>
                </div>
              )}
            </Show>
          </AccountStateBoundary>
          <Show when={props.refusal}>{(refusal) => <ProductionErrorDetail detail={refusal()} />}</Show>
        </section>
      </Show>
      <Show when={state.continuationVisible()}>
        <a class="w-fit rounded-control px-3 py-2 text-sm text-accent hover:bg-hover" href={state.continuationHref()}>
          {messageTranslate("shell.nav.organizations")}
        </a>
      </Show>
    </div>
  )
}
