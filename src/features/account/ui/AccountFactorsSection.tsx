import { mdiArrowRight } from "@adaptive-ds/mdi/mdiArrowRight.js"
import { mdiCellphoneKey } from "@adaptive-ds/mdi/mdiCellphoneKey.js"
import { mdiCheck } from "@adaptive-ds/mdi/mdiCheck.js"
import { mdiClose } from "@adaptive-ds/mdi/mdiClose.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiPencilOutline } from "@adaptive-ds/mdi/mdiPencilOutline.js"
import { mdiTrashCanOutline } from "@adaptive-ds/mdi/mdiTrashCanOutline.js"
import { mdiPlus } from "@adaptive-ds/mdi/mdiPlus.js"
import { mdiRefresh } from "@adaptive-ds/mdi/mdiRefresh.js"
import { For, Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { LoaderSpin4Square } from "#ui/static/loaders/LoaderSpin4Square.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { AccountAreaButton } from "./AccountAreaButton.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountRow } from "./AccountRow.js"
import { accountFactorsSectionStateCreate } from "./accountFactorsSectionStateCreate.js"
import { accountSecuritySectionIds } from "./accountSecuritySectionIds.js"
import type { AccountSecurityViewState } from "./accountSecurityViewState.js"

export function AccountFactorsSection(props: { readonly state: AccountSecurityViewState }) {
  const state = accountFactorsSectionStateCreate(() => props.state)
  return (
    <AccountPanel
      actions={
        <AccountAreaButton
          disabled={props.state.pendingId()?.startsWith("totp:")}
          icon={mdiPlus}
          label={messageTranslate("account.factors.addTotp")}
          onClick={() => props.state.totpDialogOpenSet(true)}
        />
      }
      description={messageTranslate("account.factors.description")}
      facts={state.summaryFacts()}
      icon={mdiCellphoneKey}
      id={accountSecuritySectionIds.factors}
      manageLabel={messageTranslate("account.tile.manage")}
      status={messageTranslate(state.enrolled() ? "account.status.configured" : "account.status.notConfigured")}
      statusTone={state.enrolled() ? "success" : "danger"}
      title={messageTranslate("account.factors.authenticator")}
    >
      <ul
        aria-label={messageTranslate("account.security.authenticators")}
        class="m-0 mt-1 list-none divide-y divide-border-subtle p-0"
      >
        <Show when={state.enrollments().length === 0}>
          <li class="px-3 py-3 text-sm text-muted-foreground">{messageTranslate("account.factors.missing")}</li>
        </Show>
        <For each={state.enrollments()}>
          {(enrollment) => (
            <AccountRow
              actions={
                <>
                  <Show when={enrollment.status === "active"}>
                    <AuthenticatedIconButton
                      disabled={props.state.pendingId()?.startsWith("totp:")}
                      icon={mdiPencilOutline}
                      label={messageTranslate("account.factors.authenticatorName")}
                      onClick={() => state.renameDialogOpenSet(enrollment.id, enrollment.label, true)}
                    />
                  </Show>
                  <AuthenticatedIconButton
                    disabled={props.state.pendingId()?.startsWith("totp:")}
                    icon={mdiTrashCanOutline}
                    label={messageTranslate("account.factors.removeTotp")}
                    onClick={() => void state.renameRemove(enrollment.id)}
                    tone="danger"
                  />
                </>
              }
              badges={
                <AuthenticatedStatus
                  label={
                    enrollment.status === "active"
                      ? messageTranslate("account.status.configured")
                      : messageTranslate("account.profile.verificationPending")
                  }
                  tone={enrollment.status === "active" ? "success" : "neutral"}
                />
              }
              icon={mdiCellphoneKey}
              title={enrollment.label}
            />
          )}
        </For>
      </ul>
      <For each={state.enrollments()}>
        {(enrollment) => (
          <AuthenticatedDialog
            description={messageTranslate("account.factors.description")}
            onOpenChange={(open) => state.renameDialogOpenSet(enrollment.id, enrollment.label, open)}
            open={state.renameDialogOpen(enrollment.id)}
            title={enrollment.label}
          >
            <form class="grid gap-3" onSubmit={state.renameSubmit}>
              <div class="grid gap-1">
                <Label for={`account-totp-label-${enrollment.id}`}>
                  {messageTranslate("account.factors.authenticatorName")}
                </Label>
                <AuthenticatedInput
                  disabled={props.state.pendingId() === `totp:rename:${enrollment.id}`}
                  id={`account-totp-label-${enrollment.id}`}
                  maxlength={128}
                  onInput={state.renameLabelInput}
                  required
                  value={state.renameLabel()}
                />
              </div>
              <div>
                <AuthenticatedButton
                  disabled={props.state.pendingId() === `totp:rename:${enrollment.id}`}
                  icon={mdiContentSave}
                  type="submit"
                >
                  {messageTranslate("common.save")}
                </AuthenticatedButton>
              </div>
            </form>
          </AuthenticatedDialog>
        )}
      </For>
      <AuthenticatedDialog
        description={messageTranslate("account.factors.totpSecretOnce")}
        onOpenChange={props.state.totpDialogOpenSet}
        open={props.state.totpDialogOpen()}
        title={messageTranslate("account.factors.finishTotp")}
      >
        <Show when={!state.startPending()} fallback={<AccountFactorsSectionLoading />}>
          <Show when={props.state.totpSetup()}>
            {(setup) => (
              <div class="grid min-w-0 gap-2.5">
                <code class="block overflow-x-auto rounded-control border border-line-subtle bg-muted px-2 py-1.5 font-mono text-xs tracking-wider">
                  {setup().secret}
                </code>
                <p class="break-all font-mono text-xs text-muted-foreground">{setup().otpauthUri}</p>
                <div class="grid min-w-0 gap-1">
                  <Label for="account-totp-code">{messageTranslate("account.factors.verificationCode")}</Label>
                  <AuthenticatedInput
                    autocomplete="one-time-code"
                    class="font-mono"
                    disabled={state.confirmPending()}
                    id="account-totp-code"
                    inputmode="numeric"
                    maxlength={6}
                    onInput={props.state.codeInput}
                    value={props.state.code()}
                  />
                </div>
                <AuthenticatedButton
                  disabled={state.confirmDisabled()}
                  icon={mdiCheck}
                  onClick={props.state.totpConfirm}
                >
                  {state.confirmPending()
                    ? messageTranslate("common.loading")
                    : messageTranslate("account.factors.confirm")}
                </AuthenticatedButton>
              </div>
            )}
          </Show>
        </Show>
        <Show when={props.state.totpError()}>
          {(error) => <AuthenticatedNotice class="mt-3" message={error()} tone="danger" />}
        </Show>
        <div class="mt-3">
          <AuthenticatedButton icon={mdiClose} onClick={props.state.totpSetupDismiss} variant="ghost">
            {messageTranslate("common.cancel")}
          </AuthenticatedButton>
        </div>
      </AuthenticatedDialog>
      <AuthenticatedDialog
        description={messageTranslate("account.factors.stepUpDescription")}
        onOpenChange={(open) => {
          if (!open) props.state.totpRemoveStepUpCancel()
        }}
        open={state.stepUpOpen()}
        title={messageTranslate("account.confirmTitle")}
      >
        <Show
          when={props.state.totpRemoveStepUpChallenge()}
          fallback={
            <Show
              when={props.state.totpRemoveStepUpPending()}
              fallback={
                <div class="grid gap-3">
                  <Show when={props.state.totpRemoveStepUpError()}>
                    {(error) => <AuthenticatedNotice message={error()} tone="danger" />}
                  </Show>
                  <div>
                    <AuthenticatedButton
                      icon={mdiRefresh}
                      onClick={() => void props.state.totpRemoveStepUpStart(props.state.totpRemoveStepUpEnrollmentId())}
                      type="button"
                    >
                      {messageTranslate("common.retry")}
                    </AuthenticatedButton>
                  </div>
                </div>
              }
            >
              <AccountFactorsSectionLoading />
            </Show>
          }
        >
          <form class="grid gap-3" onSubmit={state.stepUpSubmit}>
            <p class="text-sm text-muted-foreground">
              {messageTranslate(
                state.stepUpFactor() === "email_otp"
                  ? "account.factors.emailOtp"
                  : state.stepUpFactor() === "passkey"
                    ? "account.factors.passkeys"
                    : "account.factors.totp",
              )}
            </p>
            <div class="grid gap-1">
              <Label for="account-totp-step-up-code">{messageTranslate("account.factors.verificationCode")}</Label>
              <AuthenticatedInput
                autocomplete="one-time-code"
                class="font-mono"
                disabled={props.state.totpRemoveStepUpPending()}
                id="account-totp-step-up-code"
                inputmode="numeric"
                maxlength={6}
                onInput={props.state.totpRemoveStepUpCodeInput}
                value={props.state.totpRemoveStepUpCode()}
              />
            </div>
            <Show when={props.state.totpRemoveStepUpError()}>
              {(error) => <AuthenticatedNotice message={error()} tone="danger" />}
            </Show>
            <div class="flex flex-wrap gap-2">
              <AuthenticatedButton
                disabled={props.state.totpRemoveStepUpPending() || !/^\d{6}$/.test(props.state.totpRemoveStepUpCode())}
                icon={mdiArrowRight}
                type="submit"
              >
                {props.state.totpRemoveStepUpPending()
                  ? messageTranslate("common.loading")
                  : messageTranslate("common.continue")}
              </AuthenticatedButton>
              <AuthenticatedButton
                icon={mdiClose}
                onClick={props.state.totpRemoveStepUpCancel}
                type="button"
                variant="ghost"
              >
                {messageTranslate("common.cancel")}
              </AuthenticatedButton>
            </div>
          </form>
        </Show>
      </AuthenticatedDialog>
    </AccountPanel>
  )
}

function AccountFactorsSectionLoading() {
  return (
    <div class="grid min-h-28 place-items-center text-center" role="status">
      <div>
        <LoaderSpin4Square class="mx-auto text-accent" />
        <p class="mt-3 text-sm text-muted-foreground">{messageTranslate("common.loading")}</p>
      </div>
    </div>
  )
}
