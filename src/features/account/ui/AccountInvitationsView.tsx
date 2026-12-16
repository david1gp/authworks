import { mdiArrowRight } from "@adaptive-ds/mdi/mdiArrowRight.js"
import { mdiEmailOutline } from "@adaptive-ds/mdi/mdiEmailOutline.js"
import { For, Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { authenticatedButtonClassGet } from "../../../ui/authenticated/authenticatedButtonClassGet.js"
import { AuthenticatedPageBody } from "../../../ui/authenticated/AuthenticatedPageBody.js"
import { localeDateFormat } from "../../../ui/i18n/model/localeDateFormat.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { OrganizationInvitation } from "../../organizations/public/organizationInvitationSchema.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountRoleList } from "./AccountRoleList.js"
import { AccountRow } from "./AccountRow.js"
import { AccountStateBoundary } from "./AccountStateBoundary.js"
import { accountAccessBoundaryStateGet } from "./accountAccessBoundaryStateGet.js"
import type { AccountAccessStatus } from "./accountAccessStatusSchema.js"

/** Pending invitations as one compact list with a clear "open" action per row. */
export function AccountInvitationsView(props: {
  readonly error?: string
  readonly invitationHref?: string
  readonly invitations: readonly OrganizationInvitation[]
  readonly onRetry: () => void
  readonly organizationsHref: string
  readonly status: AccountAccessStatus
}) {
  const boundary = () =>
    accountAccessBoundaryStateGet(props.status, {
      emptyDetail: messageTranslate("account.access.invitationEmpty"),
      error: props.error,
    })
  return (
    <AuthenticatedPageBody class="gap-3">
      <AccountStateBoundary detail={boundary().detail} onRetry={props.onRetry} state={boundary().state}>
        <AccountPanel
          description={messageTranslate("account.access.invitationDescription")}
          icon={mdiEmailOutline}
          summary={String(props.invitations.length)}
          title={messageTranslate("shell.nav.invitations")}
        >
          <ul
            aria-label={messageTranslate("shell.nav.invitations")}
            class="m-0 mt-1 list-none divide-y divide-border-subtle p-0"
          >
            <For each={props.invitations}>
              {(invitation) => (
                <AccountRow
                  actions={
                    <Show
                      fallback={
                        <span class="max-w-48 text-xs text-muted-foreground">
                          {messageTranslate("account.access.invitationMissing")}
                        </span>
                      }
                      when={props.invitationHref}
                    >
                      {(href) => (
                        <a class={authenticatedButtonClassGet("outline", "md")} href={href()}>
                          {messageTranslate("account.access.invitationOpen")}
                          <Icon aria-hidden="true" class="size-4" path={mdiArrowRight} />
                        </a>
                      )}
                    </Show>
                  }
                  badges={<AccountRoleList values={invitation.roles} />}
                  class="py-2"
                  icon={mdiEmailOutline}
                  subtitle={
                    <span class="tabular-nums">
                      <span class="font-mono">{invitation.organizationId}</span>
                      {" · "}
                      {messageTranslate("admin.organizations.invitations.expires")}{" "}
                      {localeDateFormat(invitation.expiresAt, { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  }
                  title={
                    <h2 class="m-0 truncate text-sm font-medium">
                      {messageTranslate("account.access.invitationFor", { email: invitation.email })}
                    </h2>
                  }
                />
              )}
            </For>
          </ul>
        </AccountPanel>
      </AccountStateBoundary>

      <div>
        <a class="text-sm font-medium text-accent hover:underline" href={props.organizationsHref}>
          {messageTranslate("shell.nav.organizations")}
        </a>
      </div>
    </AuthenticatedPageBody>
  )
}
