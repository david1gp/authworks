import { mdiAccountOutline } from "@adaptive-ds/mdi/mdiAccountOutline.js"
import { mdiClockOutline } from "@adaptive-ds/mdi/mdiClockOutline.js"
import { mdiEmailOutline } from "@adaptive-ds/mdi/mdiEmailOutline.js"
import { mdiPhoneOutline } from "@adaptive-ds/mdi/mdiPhoneOutline.js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { AccountIdentityCopyButton } from "./AccountIdentityCopyButton.js"
import { AccountProfilePictureField } from "./AccountProfilePictureField.js"
import { AccountSecurityProgress } from "./AccountSecurityProgress.js"
import type { AccountPictureViewStatus } from "./accountPictureViewStatus.js"
import type { accountSecurityProgressStateCreate } from "./accountSecurityProgressStateCreate.js"

/**
 * The profile card, two columns from `md`: identity on the left (avatar, name, @username, email, phone with
 * copy buttons on hover) and the bounded multi-factor block on the right behind a vertical divider. Below
 * `md` the block stacks under the identity behind a horizontal divider.
 */
export function AccountProfileIdentityStrip(props: {
  readonly displayName: string
  readonly email: string
  readonly emailVerified: boolean
  readonly onPictureRemove: () => void
  readonly onPictureUpload: (file: File) => void
  readonly pictureErrorDetail?: ProductionErrorDetailValue
  readonly pictureStatus: AccountPictureViewStatus
  readonly pictureUrl: string
  readonly phoneNumber?: string
  readonly phoneVerified: boolean
  readonly securityProgress?: ReturnType<typeof accountSecurityProgressStateCreate>
  readonly userName: string
}) {
  const pendingTitle = () => messageTranslate("account.profile.verificationPending")

  return (
    <div
      class="grid min-w-0 gap-4 rounded-panel border border-border-subtle bg-background p-3 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-0"
      data-account-identity
    >
      <div class="flex min-w-0 items-center gap-4 md:pe-5">
        <AccountProfilePictureField
          errorDetail={props.pictureErrorDetail}
          onRemove={props.onPictureRemove}
          onUpload={props.onPictureUpload}
          status={props.pictureStatus}
          url={props.pictureUrl}
        />
        <div class="grid min-w-0 flex-1 gap-0.5">
          <div class="group/identity flex min-w-0 items-center gap-1.5 text-base font-semibold">
            <span
              class={["min-w-0 break-words", { "font-normal text-muted-foreground": !props.displayName }]}
              title={messageTranslate("account.profile.displayName")}
            >
              {props.displayName || messageTranslate("account.profile.notSet")}
            </span>
            {props.displayName ? (
              <AccountIdentityCopyButton
                label={messageTranslate("account.profile.displayName")}
                value={props.displayName}
              />
            ) : null}
          </div>
          <div
            class="group/identity flex min-w-0 items-center gap-1.5 font-mono text-sm text-muted-foreground"
            title={messageTranslate("account.profile.userName")}
          >
            <Icon
              aria-label={messageTranslate("account.profile.userName")}
              class="size-4 shrink-0"
              path={mdiAccountOutline}
              title={messageTranslate("account.profile.userName")}
            />
            <span class="min-w-0 break-all">
              {props.userName ? `@${props.userName}` : messageTranslate("account.profile.notSet")}
            </span>
            {props.userName ? (
              <AccountIdentityCopyButton label={messageTranslate("account.profile.userName")} value={props.userName} />
            ) : null}
          </div>
          <div class="group/identity flex min-w-0 items-center gap-1.5 text-sm">
            <Icon
              aria-label={messageTranslate("account.profile.email")}
              class="size-4 shrink-0 text-muted-foreground"
              path={mdiEmailOutline}
              title={messageTranslate("account.profile.email")}
            />
            <span class={["min-w-0 break-all", { "text-muted-foreground": !props.email }]}>
              {props.email || messageTranslate("account.profile.emailMissing")}
            </span>
            {props.email ? (
              <>
                <AccountIdentityCopyButton label={messageTranslate("account.profile.email")} value={props.email} />
                {props.emailVerified ? null : (
                  <Icon
                    aria-label={pendingTitle()}
                    class="size-4 shrink-0 text-warning"
                    path={mdiClockOutline}
                    title={pendingTitle()}
                  />
                )}
              </>
            ) : null}
          </div>
          {props.phoneNumber ? (
            <div class="group/identity flex min-w-0 items-center gap-1.5 text-sm">
              <Icon
                aria-label={messageTranslate("account.profile.phoneNumber")}
                class="size-4 shrink-0 text-muted-foreground"
                path={mdiPhoneOutline}
                title={messageTranslate("account.profile.phoneNumber")}
              />
              <span class="min-w-0 break-all">{props.phoneNumber}</span>
              <AccountIdentityCopyButton
                label={messageTranslate("account.profile.phoneNumber")}
                value={props.phoneNumber}
              />
              {props.phoneVerified ? null : (
                <Icon
                  aria-label={pendingTitle()}
                  class="size-4 shrink-0 text-warning"
                  path={mdiClockOutline}
                  title={pendingTitle()}
                />
              )}
            </div>
          ) : null}
        </div>
      </div>
      {props.securityProgress ? (
        <div class="min-w-0 border-t border-border-subtle pt-3 md:border-t-0 md:border-s md:ps-5 md:pt-0">
          <AccountSecurityProgress state={props.securityProgress} />
        </div>
      ) : null}
    </div>
  )
}
