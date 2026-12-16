import { mdiAccountOutline } from "@adaptive-ds/mdi/mdiAccountOutline.js"
import { mdiClockOutline } from "@adaptive-ds/mdi/mdiClockOutline.js"
import { mdiEmailOutline } from "@adaptive-ds/mdi/mdiEmailOutline.js"
import { mdiPhoneOutline } from "@adaptive-ds/mdi/mdiPhoneOutline.js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { AccountIdentityCopyButton } from "./AccountIdentityCopyButton.js"
import { AccountProfilePictureField } from "./AccountProfilePictureField.js"
import { AccountSecurityProgress } from "./AccountSecurityProgress.js"
import type { AccountPictureViewStatus } from "./accountPictureViewStatus.js"
import type { accountSecurityProgressStateCreate } from "./accountSecurityProgressStateCreate.js"

export function AccountProfileIdentityStrip(props: {
  readonly displayName: string
  readonly email: string
  readonly emailVerified: boolean
  readonly onPictureRemove: () => void
  readonly onPictureUpload: (file: File) => void
  readonly pictureErrorMessage?: string
  readonly pictureStatus: AccountPictureViewStatus
  readonly pictureUrl: string
  readonly phoneNumber?: string
  readonly phoneVerified: boolean
  readonly securityProgress?: ReturnType<typeof accountSecurityProgressStateCreate>
  readonly userName: string
}) {
  const emailTitle = () => messageTranslate("account.profile.verificationPending")
  const phoneTitle = () => messageTranslate("account.profile.verificationPending")

  return (
    <div
      class="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-3 rounded-panel border border-border-subtle bg-background p-3"
      data-account-identity
    >
      <AccountProfilePictureField
        errorMessage={props.pictureErrorMessage}
        onRemove={props.onPictureRemove}
        onUpload={props.onPictureUpload}
        status={props.pictureStatus}
        url={props.pictureUrl}
      />
      <div class="grid min-w-0 flex-1 gap-1 sm:basis-80">
        <div class="group/identity flex min-w-0 items-center gap-1.5 text-base font-semibold">
          <span
            class={[
              "min-w-0 break-words",
              {
                "font-normal text-muted-foreground": !props.displayName,
              },
            ]}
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
        <div class="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-sm">
          <div
            class="group/identity flex min-w-0 items-center gap-1 font-mono text-muted-foreground"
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
          <div class="group/identity flex min-w-0 items-center gap-1">
            <Icon
              aria-label={messageTranslate("account.profile.email")}
              class="size-4 shrink-0 text-muted-foreground"
              path={mdiEmailOutline}
              title={messageTranslate("account.profile.email")}
            />
            <span
              class={[
                "min-w-0 break-all",
                {
                  "text-muted-foreground": !props.email,
                },
              ]}
            >
              {props.email || messageTranslate("account.profile.emailMissing")}
            </span>
            {props.email ? (
              <>
                <AccountIdentityCopyButton label={messageTranslate("account.profile.email")} value={props.email} />
                {props.emailVerified ? null : (
                  <Icon
                    aria-label={emailTitle()}
                    class="size-4 shrink-0 text-warning"
                    path={mdiClockOutline}
                    title={emailTitle()}
                  />
                )}
              </>
            ) : null}
          </div>
          {props.phoneNumber ? (
            <div class="group/identity flex min-w-0 items-center gap-1">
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
                  aria-label={phoneTitle()}
                  class="size-4 shrink-0 text-warning"
                  path={mdiClockOutline}
                  title={phoneTitle()}
                />
              )}
            </div>
          ) : null}
        </div>
      </div>
      {props.securityProgress ? (
        <div class="min-w-0 basis-full self-start lg:basis-[32rem]">
          <AccountSecurityProgress state={props.securityProgress} />
        </div>
      ) : null}
    </div>
  )
}
