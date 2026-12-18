import { mdiCheckCircleOutline } from "@adaptive-ds/mdi/mdiCheckCircleOutline.js"
import { mdiPencilOutline } from "@adaptive-ds/mdi/mdiPencilOutline.js"
import { mdiPhoneOutline } from "@adaptive-ds/mdi/mdiPhoneOutline.js"
import { mdiPhonePlusOutline } from "@adaptive-ds/mdi/mdiPhonePlusOutline.js"
import { mdiPhoneRefreshOutline } from "@adaptive-ds/mdi/mdiPhoneRefreshOutline.js"
import { mdiPlus } from "@adaptive-ds/mdi/mdiPlus.js"
import { mdiRefresh } from "@adaptive-ds/mdi/mdiRefresh.js"
import { Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionErrorNotice } from "../../../ui/production/ProductionErrorNotice.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountTileAction } from "./AccountTileAction.js"
import type { AccountPhoneViewStatus } from "./accountPhoneViewStatus.js"

/** The phone panel shows the number inline; changing it runs the OTP flow inside a dialog. */
export function AccountProfilePhoneSection(props: {
  readonly addDialogOpen: boolean
  readonly candidate: string
  readonly challengeActive: boolean
  readonly code: string
  readonly errorDetail?: ProductionErrorDetailValue
  readonly onAddDialogOpenChange: (open: boolean) => void
  readonly onCancel: () => void
  readonly onCodeInput: (value: string) => void
  readonly onInput: (value: string) => void
  readonly onResend: () => void
  readonly onStart: (event: SubmitEvent) => void
  readonly onVerify: (event: SubmitEvent) => void
  readonly phoneNumber?: string
  readonly status: AccountPhoneViewStatus
  readonly validationMessage?: string
  readonly verified: boolean
}) {
  const changeLabel = () =>
    messageTranslate(props.phoneNumber ? "account.profile.phoneChange" : "account.profile.phoneAdd")
  const facts = () =>
    props.phoneNumber
      ? [props.phoneNumber, ...(props.verified ? [] : [messageTranslate("account.profile.verificationPending")])]
      : [messageTranslate("account.facts.phoneNone")]
  return (
    <AccountPanel
      facts={facts()}
      icon={mdiPhoneOutline}
      notice={
        <>
          <Show when={!props.addDialogOpen && props.errorDetail}>
            {(detail) => <ProductionErrorNotice class="mt-1.5" detail={detail()} />}
          </Show>
          <Show when={props.status === "success"}>
            <AuthenticatedNotice class="mt-1.5" message={messageTranslate("account.profile.phoneSaved")} />
          </Show>
        </>
      }
      tileAction={
        <AccountTileAction
          icon={props.phoneNumber ? mdiPencilOutline : mdiPlus}
          label={messageTranslate(props.phoneNumber ? "account.tile.edit" : "account.tile.add")}
          onClick={() => props.onAddDialogOpenChange(true)}
          title={messageTranslate("account.profile.phoneNumbers")}
        />
      }
      title={messageTranslate("account.profile.phoneNumbers")}
    >
      <AuthenticatedDialog
        description={messageTranslate("account.profile.phoneDescription")}
        onOpenChange={props.onAddDialogOpenChange}
        open={props.addDialogOpen}
        title={changeLabel()}
      >
        <Show
          when={props.challengeActive}
          fallback={
            <form class="grid gap-4" onSubmit={props.onStart}>
              <div class="grid min-w-0 gap-1.5">
                <Label for="account-phone-number">
                  {props.phoneNumber
                    ? messageTranslate("account.profile.phoneNew")
                    : messageTranslate("account.profile.phoneNumber")}
                </Label>
                <AuthenticatedInput
                  autocomplete="tel"
                  id="account-phone-number"
                  inputmode="tel"
                  maxlength={16}
                  onInput={(event) => props.onInput(event.currentTarget.value)}
                  placeholder={messageTranslate("account.profile.phonePlaceholder")}
                  required
                  type="tel"
                  value={props.candidate}
                />
                <p class="text-xs leading-relaxed text-muted-foreground">
                  {messageTranslate("account.profile.phoneHint")}
                </p>
              </div>
              <div>
                <AuthenticatedButton disabled={props.status === "sending"} icon={mdiPhonePlusOutline} type="submit">
                  {props.status === "sending"
                    ? messageTranslate("account.profile.phoneSending")
                    : messageTranslate(props.phoneNumber ? "account.profile.phoneChange" : "account.profile.phoneAdd")}
                </AuthenticatedButton>
              </div>
            </form>
          }
        >
          <form class="grid gap-4" onSubmit={props.onVerify}>
            <p class="text-sm leading-relaxed text-muted-foreground">
              {messageTranslate("account.profile.phoneCodeSent", { phoneNumber: props.candidate })}
            </p>
            <div class="grid min-w-0 max-w-xs gap-1.5">
              <Label for="account-phone-code">{messageTranslate("account.profile.phoneCode")}</Label>
              <AuthenticatedInput
                autocomplete="one-time-code"
                class="font-mono tracking-[0.2em]"
                id="account-phone-code"
                inputmode="numeric"
                maxlength={6}
                onInput={(event) => props.onCodeInput(event.currentTarget.value)}
                pattern="[0-9]{6}"
                required
                value={props.code}
              />
            </div>
            <div class="flex flex-wrap gap-2">
              <AuthenticatedButton
                disabled={props.status === "verifying" || props.status === "sending"}
                icon={mdiCheckCircleOutline}
                type="submit"
              >
                {props.status === "verifying"
                  ? messageTranslate("account.profile.phoneVerifying")
                  : messageTranslate("account.profile.phoneVerify")}
              </AuthenticatedButton>
              <AuthenticatedButton
                disabled={props.status === "sending" || props.status === "verifying"}
                icon={mdiRefresh}
                onClick={props.onResend}
                type="button"
                variant="outline"
              >
                {props.status === "sending"
                  ? messageTranslate("account.profile.phoneSending")
                  : messageTranslate("account.profile.phoneResend")}
              </AuthenticatedButton>
              <AuthenticatedButton icon={mdiPhoneRefreshOutline} onClick={props.onCancel} type="button" variant="ghost">
                {messageTranslate("account.profile.phoneDifferent")}
              </AuthenticatedButton>
            </div>
          </form>
        </Show>

        <div class="mt-4 grid gap-2 empty:hidden">
          <Show when={props.validationMessage}>
            {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
          </Show>
          <Show when={props.errorDetail}>{(detail) => <ProductionErrorNotice detail={detail()} />}</Show>
        </div>
      </AuthenticatedDialog>
    </AccountPanel>
  )
}
