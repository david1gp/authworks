import { mdiCheckCircleOutline } from "@adaptive-ds/mdi/mdiCheckCircleOutline.js"
import { mdiEmailEditOutline } from "@adaptive-ds/mdi/mdiEmailEditOutline.js"
import { mdiEmailFastOutline } from "@adaptive-ds/mdi/mdiEmailFastOutline.js"
import { mdiEmailOutline } from "@adaptive-ds/mdi/mdiEmailOutline.js"
import { mdiEmailPlusOutline } from "@adaptive-ds/mdi/mdiEmailPlusOutline.js"
import { mdiRefresh } from "@adaptive-ds/mdi/mdiRefresh.js"
import { mdiStarOutline } from "@adaptive-ds/mdi/mdiStarOutline.js"
import { mdiTrashCanOutline } from "@adaptive-ds/mdi/mdiTrashCanOutline.js"
import { For, Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionErrorNotice } from "../../../ui/production/ProductionErrorNotice.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import type { UserEmailAddress } from "../../users/public/userEmailAddressSchema.js"
import { AccountAreaButton } from "./AccountAreaButton.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountRow } from "./AccountRow.js"
import { accountEmailAddressViewStateCreate } from "./accountEmailAddressViewStateCreate.js"
import type { AccountEmailViewStatus } from "./accountEmailViewStatus.js"

type AccountEmailAddressViewProps = {
  readonly actionId?: string
  readonly addDialogOpen: boolean
  readonly addresses: readonly UserEmailAddress[]
  readonly candidate: string
  readonly challengeActive: boolean
  readonly errorDetail?: ProductionErrorDetailValue
  readonly onAddCancel: () => void
  readonly onAddDialogOpenChange: (open: boolean) => void
  readonly onAddResend: () => void
  readonly onAddStart: (event: SubmitEvent) => void
  readonly onAddVerify: (event: SubmitEvent) => void
  readonly onCandidateInput: (value: string) => void
  readonly onPrimarySet: (emailId: string) => void
  readonly onRemove: (emailId: string) => void
  readonly onRetry: () => void
  readonly onTokenInput: (value: string) => void
  readonly status: AccountEmailViewStatus
  readonly token: string
  readonly validationMessage?: string
}

export function AccountEmailAddressView(props: AccountEmailAddressViewProps) {
  const state = accountEmailAddressViewStateCreate(() => props.addresses)
  return (
    <AccountPanel
      actions={
        <>
          <AuthenticatedIconButton
            icon={mdiRefresh}
            label={messageTranslate("account.profile.emailRefresh")}
            onClick={props.onRetry}
          />
          <AccountAreaButton
            icon={mdiEmailPlusOutline}
            label={messageTranslate("account.profile.emailAdd")}
            onClick={() => props.onAddDialogOpenChange(true)}
          />
        </>
      }
      description={messageTranslate("account.profile.emailDescription")}
      facts={state.summaryFacts()}
      icon={mdiEmailOutline}
      manageLabel={messageTranslate("account.tile.manage")}
      title={messageTranslate("account.profile.emailAddresses")}
    >
      <ul
        aria-label={messageTranslate("account.profile.emailAddresses")}
        class="m-0 list-none divide-y divide-border-subtle p-0"
      >
        <Show when={props.addresses.length === 0}>
          <li class="px-3 py-3 text-sm text-muted-foreground">
            {messageTranslate("account.profile.emailAddressesEmpty")}
          </li>
        </Show>
        <For each={props.addresses}>
          {(address) => (
            <AccountRow
              actions={
                <>
                  <Show when={!address.isPrimary}>
                    <AuthenticatedIconButton
                      disabled={!address.verified || props.actionId !== undefined}
                      icon={mdiStarOutline}
                      label={messageTranslate("account.profile.emailMakePrimary")}
                      onClick={() => props.onPrimarySet(address.id)}
                    />
                  </Show>
                  <AuthenticatedIconButton
                    disabled={address.isPrimary || props.actionId !== undefined}
                    icon={mdiTrashCanOutline}
                    label={
                      address.isPrimary
                        ? messageTranslate("account.profile.emailPrimaryRemoveBlocked")
                        : messageTranslate("account.profile.emailRemove")
                    }
                    onClick={() => props.onRemove(address.id)}
                    tone="danger"
                  />
                </>
              }
              badges={
                <>
                  <Show when={address.isPrimary}>
                    <AuthenticatedStatus label={messageTranslate("account.profile.emailPrimary")} tone="accent" />
                  </Show>
                  <Show when={!address.verified}>
                    <AuthenticatedStatus
                      label={messageTranslate("account.profile.verificationPending")}
                      tone="warning"
                    />
                  </Show>
                </>
              }
              title={address.email}
            />
          )}
        </For>
      </ul>
      <div class="grid gap-2 px-3 pb-3 empty:hidden">
        <Show when={!props.addDialogOpen && props.errorDetail}>
          {(detail) => <ProductionErrorNotice detail={detail()} />}
        </Show>
        <Show when={props.status === "success"}>
          <AuthenticatedNotice message={messageTranslate("account.profile.emailAddressesSaved")} />
        </Show>
      </div>
      <AuthenticatedDialog
        description={messageTranslate("account.profile.emailAddDescription")}
        onOpenChange={props.onAddDialogOpenChange}
        open={props.addDialogOpen}
        title={messageTranslate("account.profile.emailAddTitle")}
      >
        <Show
          when={props.challengeActive}
          fallback={
            <form class="grid gap-3" onSubmit={props.onAddStart}>
              <div class="grid min-w-0 gap-1">
                <Label for="account-email-new">{messageTranslate("account.profile.emailNew")}</Label>
                <AuthenticatedInput
                  autocomplete="email"
                  id="account-email-new"
                  onInput={(event) => props.onCandidateInput(event.currentTarget.value)}
                  required
                  type="email"
                  value={props.candidate}
                />
              </div>
              <div>
                <AuthenticatedButton disabled={props.status === "sending"} icon={mdiEmailPlusOutline} type="submit">
                  {props.status === "sending"
                    ? messageTranslate("account.profile.emailSending")
                    : messageTranslate("account.profile.emailAdd")}
                </AuthenticatedButton>
              </div>
            </form>
          }
        >
          <form class="grid gap-3" onSubmit={props.onAddVerify}>
            <p class="text-xs text-muted-foreground">
              {props.candidate.length === 0
                ? messageTranslate("account.profile.emailCodeSentGeneric")
                : messageTranslate("account.profile.emailCodeSent", { email: props.candidate })}
            </p>
            <div class="grid min-w-0 gap-1">
              <Label for="account-email-token">{messageTranslate("account.profile.emailToken")}</Label>
              <AuthenticatedInput
                autocomplete="one-time-code"
                class="font-mono"
                id="account-email-token"
                onInput={(event) => props.onTokenInput(event.currentTarget.value)}
                required
                value={props.token}
              />
            </div>
            <div class="flex flex-wrap gap-1.5">
              <AuthenticatedButton
                disabled={props.status === "verifying" || props.status === "sending"}
                icon={mdiCheckCircleOutline}
                type="submit"
              >
                {props.status === "verifying"
                  ? messageTranslate("account.profile.emailVerifying")
                  : messageTranslate("account.profile.emailVerify")}
              </AuthenticatedButton>
              <AuthenticatedButton
                disabled={props.status === "sending" || props.status === "verifying"}
                icon={mdiEmailFastOutline}
                onClick={props.onAddResend}
                type="button"
                variant="outline"
              >
                {props.status === "sending"
                  ? messageTranslate("account.profile.emailSending")
                  : messageTranslate("account.profile.emailResend")}
              </AuthenticatedButton>
              <AuthenticatedButton icon={mdiEmailEditOutline} onClick={props.onAddCancel} type="button" variant="ghost">
                {messageTranslate("account.profile.emailDifferent")}
              </AuthenticatedButton>
            </div>
          </form>
        </Show>

        <div class="mt-3 grid gap-2 empty:hidden">
          <Show when={props.validationMessage}>
            {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
          </Show>
          <Show when={props.errorDetail}>{(detail) => <ProductionErrorNotice detail={detail()} />}</Show>
        </div>
      </AuthenticatedDialog>
    </AccountPanel>
  )
}
