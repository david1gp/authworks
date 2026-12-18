import { mdiAccountDetailsOutline } from "@adaptive-ds/mdi/mdiAccountDetailsOutline.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiPencilOutline } from "@adaptive-ds/mdi/mdiPencilOutline.js"
import { Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { SelectSingle } from "#ui/input/select/SelectSingle.jsx"
import { selectSingleTextDefault } from "#ui/input/select/SelectSingleTexts.js"
import type { SignalObject } from "#ui/utils/createSignalObject.js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedSelect } from "../../../ui/authenticated/AuthenticatedSelect.js"
import { languagesSupported } from "../../../ui/i18n/model/languagesSupported.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionErrorNotice } from "../../../ui/production/ProductionErrorNotice.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import type { UserEmailAddress } from "../../users/public/userEmailAddressSchema.js"
import { AccountEmailAddressView } from "./AccountEmailAddressView.js"
import { AccountExportCard } from "./AccountExportCard.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountProfileIdentityStrip } from "./AccountProfileIdentityStrip.js"
import { AccountProfilePhoneSection } from "./AccountProfilePhoneSection.js"
import { AccountStateBoundary } from "./AccountStateBoundary.js"
import { AccountTileAction } from "./AccountTileAction.js"
import { AccountTileGrid } from "./AccountTileGrid.js"
import type { AccountEmailViewStatus } from "./accountEmailViewStatus.js"
import { accountGenderItemRender } from "./accountGenderItemRender.js"
import { accountGenderOptionsGet } from "./accountGenderOptionsGet.js"
import { accountGenderValueText } from "./accountGenderValueText.js"
import type { AccountPhoneViewStatus } from "./accountPhoneViewStatus.js"
import type { AccountPictureViewStatus } from "./accountPictureViewStatus.js"
import { accountProfileViewStateCreate } from "./accountProfileViewStateCreate.js"
import type { accountSecurityProgressStateCreate } from "./accountSecurityProgressStateCreate.js"
import type { AccountViewStatus } from "./accountViewStatusSchema.js"

type AccountProfileViewProps = {
  readonly displayName: string
  readonly email: string
  readonly emailActionId?: string
  readonly emailAddDialogOpen: boolean
  readonly emailAddresses: readonly UserEmailAddress[]
  readonly emailCandidate: string
  readonly emailChallengeActive: boolean
  readonly emailErrorDetail?: ProductionErrorDetailValue
  readonly emailStatus: AccountEmailViewStatus
  readonly emailToken: string
  readonly emailValidationMessage?: string
  readonly emailVerified: boolean
  readonly errorDetail?: ProductionErrorDetailValue
  readonly exportErrorDetail?: ProductionErrorDetailValue
  readonly exportPending: boolean
  readonly firstName: string
  readonly genderSignal: SignalObject<string>
  readonly kind: "email" | "overview" | "profile"
  readonly lastName: string
  readonly nickName: string
  readonly onDisplayNameInput: (value: string) => void
  readonly onEmailAddDialogOpenChange: (open: boolean) => void
  readonly onEmailCancel: () => void
  readonly onEmailInput: (value: string) => void
  readonly onEmailResend: () => void
  readonly onEmailStart: (event: SubmitEvent) => void
  readonly onEmailTokenInput: (value: string) => void
  readonly onEmailVerify: (event: SubmitEvent) => void
  readonly onEmailPrimarySet: (emailId: string) => void
  readonly onEmailRemove: (emailId: string) => void
  readonly onExportDownload: () => void
  readonly onFirstNameInput: (value: string) => void
  readonly onLastNameInput: (value: string) => void
  readonly onNickNameInput: (value: string) => void
  readonly onPhoneAddDialogOpenChange: (open: boolean) => void
  readonly onPhoneCancel: () => void
  readonly onPhoneCodeInput: (value: string) => void
  readonly onPhoneInput: (value: string) => void
  readonly onPhoneResend: () => void
  readonly onPhoneStart: (event: SubmitEvent) => void
  readonly onPhoneVerify: (event: SubmitEvent) => void
  readonly onPictureRemove: () => void
  readonly onPictureUpload: (file: File) => void
  readonly onProfileDialogOpenChange: (open: boolean) => void
  readonly onRetry: () => void
  readonly onSubmit: (event: SubmitEvent) => void
  readonly preferredLanguage: SignalObject<string>
  readonly profileDialogOpen: boolean
  readonly profileSaving: boolean
  readonly phoneAddDialogOpen: boolean
  readonly phoneCandidate: string
  readonly phoneChallengeActive: boolean
  readonly phoneCode: string
  readonly phoneErrorDetail?: ProductionErrorDetailValue
  readonly phoneNumber?: string
  readonly phoneStatus: AccountPhoneViewStatus
  readonly phoneValidationMessage?: string
  readonly phoneVerified: boolean
  readonly pictureErrorDetail?: ProductionErrorDetailValue
  readonly pictureStatus: AccountPictureViewStatus
  readonly pictureUrl: string
  readonly securityProgress?: ReturnType<typeof accountSecurityProgressStateCreate>
  readonly status: AccountViewStatus
  readonly userName: string
  readonly validationMessage?: string
}

export function AccountProfileView(props: AccountProfileViewProps) {
  const state = accountProfileViewStateCreate({
    status: () => props.status,
    errorDetail: () => props.errorDetail,
    firstName: () => props.firstName,
    lastName: () => props.lastName,
    displayName: () => props.displayName,
    nickName: () => props.nickName,
    preferredLanguage: () => props.preferredLanguage.get(),
  })
  const personalInformationCard = () => (
    <AccountPanel
      facts={state.personalFacts()}
      icon={mdiAccountDetailsOutline}
      notice={
        <Show when={props.status === "success"}>
          <AuthenticatedNotice class="mt-1.5" message={messageTranslate("account.profile.saved")} />
        </Show>
      }
      tileAction={
        <AccountTileAction
          icon={mdiPencilOutline}
          label={messageTranslate("account.tile.edit")}
          onClick={() => props.onProfileDialogOpenChange(true)}
          title={messageTranslate("account.profile.personalInformation")}
        />
      }
      title={messageTranslate("account.profile.personalInformation")}
    >
      <AuthenticatedDialog
        description={messageTranslate("account.profile.personalDescription")}
        onOpenChange={props.onProfileDialogOpenChange}
        open={props.profileDialogOpen}
        title={messageTranslate("account.profile.edit")}
      >
        <form class="grid min-w-0 gap-3" onSubmit={props.onSubmit}>
          <div class="grid min-w-0 items-start gap-2.5 sm:grid-cols-2 [&>*]:min-w-0">
            <div class="grid min-w-0 gap-1">
              <Label for="account-first-name">{messageTranslate("account.profile.firstName")}</Label>
              <AuthenticatedInput
                id="account-first-name"
                maxlength={128}
                onInput={(event) => props.onFirstNameInput(event.currentTarget.value)}
                value={props.firstName}
              />
            </div>
            <div class="grid min-w-0 gap-1">
              <Label for="account-last-name">{messageTranslate("account.profile.lastName")}</Label>
              <AuthenticatedInput
                id="account-last-name"
                maxlength={128}
                onInput={(event) => props.onLastNameInput(event.currentTarget.value)}
                value={props.lastName}
              />
            </div>
            <div class="grid min-w-0 gap-1">
              <Label for="account-display-name">{messageTranslate("account.profile.displayName")}</Label>
              <AuthenticatedInput
                id="account-display-name"
                maxlength={128}
                onInput={(event) => props.onDisplayNameInput(event.currentTarget.value)}
                value={props.displayName}
              />
            </div>
            <div class="grid min-w-0 gap-1">
              <Label for="account-nick-name">{messageTranslate("account.profile.nickName")}</Label>
              <AuthenticatedInput
                id="account-nick-name"
                maxlength={128}
                onInput={(event) => props.onNickNameInput(event.currentTarget.value)}
                value={props.nickName}
              />
            </div>
            {/* The gender select is wrapped so its trigger never keeps a dangling
              `aria-controls` reference while the vendored listbox is unmounted. */}
            <div class="grid min-w-0 gap-1" ref={state.genderSelect.containerSet}>
              <Label>{messageTranslate("account.profile.gender")}</Label>
              <SelectSingle
                buttonProps={{
                  class: "h-9 w-full justify-between",
                  onOpenChange: state.genderSelect.openChange,
                  variant: "outline",
                }}
                class="w-full"
                getOptions={() => accountGenderOptionsGet(props.genderSignal.get())}
                renderItem={accountGenderItemRender}
                texts={{
                  ...selectSingleTextDefault,
                  selectEntry: messageTranslate("account.profile.gender.unspecified"),
                }}
                valueSignal={props.genderSignal}
                valueText={accountGenderValueText}
              />
            </div>
            <div class="grid min-w-0 gap-1">
              <Label for="account-preferred-language">{messageTranslate("account.profile.preferredLanguage")}</Label>
              <AuthenticatedSelect
                getOptions={() => ["", ...languagesSupported.map((language) => language.code)]}
                id="account-preferred-language"
                valueSignal={props.preferredLanguage}
                valueText={(code) => {
                  if (code === "") return messageTranslate("account.profile.preferredLanguage.unspecified")
                  return languagesSupported.find((language) => language.code === code)?.nativeName ?? code
                }}
              />
            </div>
          </div>

          <Show when={props.validationMessage}>
            {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
          </Show>
          <Show when={props.errorDetail}>{(detail) => <ProductionErrorNotice detail={detail()} />}</Show>
          <div class="flex flex-wrap gap-2">
            <AuthenticatedButton disabled={props.profileSaving} icon={mdiContentSave} type="submit">
              {messageTranslate("account.profile.save")}
            </AuthenticatedButton>
            <AuthenticatedButton
              disabled={props.profileSaving}
              onClick={() => props.onProfileDialogOpenChange(false)}
              type="button"
              variant="outline"
            >
              {messageTranslate("account.profile.cancel")}
            </AuthenticatedButton>
          </div>
        </form>
      </AuthenticatedDialog>
    </AccountPanel>
  )
  const contactCards = () => (
    <>
      <AccountEmailAddressView
        actionId={props.emailActionId}
        addDialogOpen={props.emailAddDialogOpen}
        addresses={props.emailAddresses}
        candidate={props.emailCandidate}
        challengeActive={props.emailChallengeActive}
        errorDetail={props.emailErrorDetail}
        onAddCancel={props.onEmailCancel}
        onAddDialogOpenChange={props.onEmailAddDialogOpenChange}
        onAddResend={props.onEmailResend}
        onAddStart={props.onEmailStart}
        onAddVerify={props.onEmailVerify}
        onCandidateInput={props.onEmailInput}
        onPrimarySet={props.onEmailPrimarySet}
        onRemove={props.onEmailRemove}
        onRetry={props.onRetry}
        onTokenInput={props.onEmailTokenInput}
        status={props.emailStatus}
        token={props.emailToken}
        validationMessage={props.emailValidationMessage}
      />
      <AccountProfilePhoneSection
        addDialogOpen={props.phoneAddDialogOpen}
        candidate={props.phoneCandidate}
        challengeActive={props.phoneChallengeActive}
        code={props.phoneCode}
        errorDetail={props.phoneErrorDetail}
        onAddDialogOpenChange={props.onPhoneAddDialogOpenChange}
        onCancel={props.onPhoneCancel}
        onCodeInput={props.onPhoneCodeInput}
        onInput={props.onPhoneInput}
        onResend={props.onPhoneResend}
        onStart={props.onPhoneStart}
        onVerify={props.onPhoneVerify}
        phoneNumber={props.phoneNumber}
        status={props.phoneStatus}
        validationMessage={props.phoneValidationMessage}
        verified={props.phoneVerified}
      />
    </>
  )
  return (
    <AccountStateBoundary
      detail={state.boundary().detail}
      errorDetail={state.boundary().errorDetail}
      onRetry={props.onRetry}
      state={state.boundary().state}
      title={state.boundary().title}
    >
      <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
        {/* Standalone email page: email addresses and phone numbers as two tiles. */}
        <Show when={props.kind === "email"}>
          <AccountTileGrid layout="halves">{contactCards()}</AccountTileGrid>
        </Show>

        <Show when={props.kind !== "email"}>
          <AccountProfileIdentityStrip
            displayName={props.displayName}
            email={props.email}
            emailVerified={props.emailVerified}
            onPictureRemove={props.onPictureRemove}
            onPictureUpload={props.onPictureUpload}
            pictureErrorDetail={props.pictureErrorDetail}
            pictureStatus={props.pictureStatus}
            pictureUrl={props.pictureUrl}
            phoneNumber={props.phoneNumber}
            phoneVerified={props.phoneVerified}
            securityProgress={props.securityProgress}
            userName={props.userName}
          />

          {/* Personal information, email addresses and phone numbers: one summary tile each. */}
          <AccountTileGrid>
            {personalInformationCard()}
            {contactCards()}
          </AccountTileGrid>
        </Show>
        <Show when={props.kind === "profile"}>
          <AccountExportCard
            exportErrorDetail={props.exportErrorDetail}
            exportPending={props.exportPending}
            onExportDownload={props.onExportDownload}
          />
        </Show>
      </div>
    </AccountStateBoundary>
  )
}
