import { type Accessor, onSettled } from "solid-js"
import * as v from "valibot"
import type { Result, ResultErr } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { confirmStateCreate } from "../../../ui/confirm/confirmStateCreate.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionErrorDetailGet } from "../../../ui/production/productionErrorDetailGet.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import { productionPageReloadStateCreate } from "../../../ui/production/productionPageReloadStateCreate.js"
import type { PasswordMeChangeResponse } from "../../passwords/public/passwordMeChangeResponseSchema.js"
import { passwordPolicyDefaults } from "../../passwords/public/passwordPolicyDefaults.js"
import type { PasswordPolicy } from "../../passwords/public/passwordPolicySchema.js"
import { passwordPolicyViolationMessageGet } from "../../passwords/ui/passwordPolicyViolationMessageGet.js"
import type { UserEmailAddressAddResendRequest } from "../../users/public/userEmailAddressAddResendRequestSchema.js"
import type { UserEmailAddressAddResendResponse } from "../../users/public/userEmailAddressAddResendResponseSchema.js"
import { userEmailAddressAddStartRequestSchema } from "../../users/public/userEmailAddressAddStartRequestSchema.js"
import type { UserEmailAddressAddStartResponse } from "../../users/public/userEmailAddressAddStartResponseSchema.js"
import type { UserEmailAddressAddVerifyRequest } from "../../users/public/userEmailAddressAddVerifyRequestSchema.js"
import { userEmailAddressAddVerifyRequestSchema } from "../../users/public/userEmailAddressAddVerifyRequestSchema.js"
import type { UserEmailAddressAddVerifyResponse } from "../../users/public/userEmailAddressAddVerifyResponseSchema.js"
import type { UserEmailAddressListResponse } from "../../users/public/userEmailAddressListResponseSchema.js"
import type { UserEmailAddressPrimarySetResponse } from "../../users/public/userEmailAddressPrimarySetResponseSchema.js"
import type { UserEmailAddressRemoveResponse } from "../../users/public/userEmailAddressRemoveResponseSchema.js"
import type { UserEmailAddress } from "../../users/public/userEmailAddressSchema.js"
import type { UserExportResponse } from "../../users/public/userExportResponseSchema.js"
import { userPictureConstraints } from "../../users/public/userPictureConstraints.js"
import type { UserProfileUpdateRequest } from "../../users/public/userProfileUpdateRequestSchema.js"
import type { UserResponse } from "../../users/public/userResponseSchema.js"
import type { User } from "../../users/public/userSchema.js"
import { whatsappOtpPhoneChangeStartRequestSchema } from "../../whatsappOtp/public/whatsappOtpPhoneChangeStartRequestSchema.js"
import type { WhatsappOtpPhoneChangeStartResponse } from "../../whatsappOtp/public/whatsappOtpPhoneChangeStartResponseSchema.js"
import { whatsappOtpPhoneChangeVerifyRequestSchema } from "../../whatsappOtp/public/whatsappOtpPhoneChangeVerifyRequestSchema.js"
import type { AccountEmailViewStatus } from "./accountEmailViewStatus.js"
import { accountExportFileDownload } from "./accountExportFileDownload.js"
import type { AccountPhoneViewStatus } from "./accountPhoneViewStatus.js"
import type { AccountPictureViewStatus } from "./accountPictureViewStatus.js"
import type { AccountViewStatus } from "./accountViewStatusSchema.js"

type AccountPageAdapter = {
  readonly deleteAccount: () => Promise<Result<UserResponse>>
  readonly emailAddressAddDemoToken?: string
  readonly emailAddressAddResend: (
    input: UserEmailAddressAddResendRequest,
  ) => Promise<Result<UserEmailAddressAddResendResponse>>
  readonly emailAddressAddStart: (input: { email: string }) => Promise<Result<UserEmailAddressAddStartResponse>>
  readonly emailAddressAddVerify: (
    input: UserEmailAddressAddVerifyRequest,
  ) => Promise<Result<UserEmailAddressAddVerifyResponse>>
  readonly emailAddressList: () => Promise<Result<UserEmailAddressListResponse>>
  readonly emailAddressPrimarySet: (emailId: string) => Promise<Result<UserEmailAddressPrimarySetResponse>>
  readonly emailAddressRemove: (emailId: string) => Promise<Result<UserEmailAddressRemoveResponse>>
  readonly exportData?: () => Promise<Result<UserExportResponse>>
  readonly loadUser: () => Promise<Result<UserResponse>>
  /** The realm password policy; without it the dialog checks against the built-in defaults. */
  readonly passwordPolicy?: () => Promise<Result<PasswordPolicy>>
  readonly phoneChangeResend: (input: {
    challengeId: string
    phoneNumber: string
  }) => Promise<Result<WhatsappOtpPhoneChangeStartResponse>>
  readonly phoneChangeStart: (input: { phoneNumber: string }) => Promise<Result<WhatsappOtpPhoneChangeStartResponse>>
  readonly phoneNumberSave: (input: { phoneNumber: string }) => Promise<Result<UserResponse>>
  readonly phoneChangeVerify: (input: {
    challengeId: string
    code: string
    phoneNumber: string
  }) => Promise<Result<UserResponse>>
  readonly profilePictureRemove: () => Promise<Result<UserResponse>>
  readonly profilePictureUpload: (file: Blob) => Promise<Result<UserResponse>>
  readonly updatePassword: (input: {
    currentPassword?: string
    newPassword: string
  }) => Promise<Result<PasswordMeChangeResponse>>
  readonly updateProfile: (input: UserProfileUpdateRequest) => Promise<Result<UserResponse>>
}

/** Last-good account content of one page kind: the profile and, on the pages that show it, the address list. */
type AccountMemorySnapshot = {
  readonly emailAddresses?: readonly UserEmailAddress[]
  readonly user: User
}

export function accountPageStateCreate(options: {
  readonly adapter: AccountPageAdapter
  readonly initialStatus?: AccountViewStatus
  readonly onPasswordChanged?: () => void
  readonly kind:
    | "delete"
    | "email"
    | "overview"
    | "password"
    | "profile"
    | Accessor<"delete" | "email" | "overview" | "password" | "profile">
}) {
  const optionKind = options.kind
  const kind: () => "delete" | "email" | "overview" | "password" | "profile" =
    typeof optionKind === "function" ? optionKind : () => optionKind
  const status = createSignalObject<AccountViewStatus>(options.initialStatus ?? "loading")
  const pageReload = productionPageReloadStateCreate()
  const user = createSignalObject<User | undefined>(undefined)
  const errorDetail = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const validationMessage = createSignalObject<string | undefined>(undefined)
  const profileDialogOpen = createSignalObject(false)
  const profileSaving = createSignalObject(false)
  const displayName = createSignalObject("")
  const firstName = createSignalObject("")
  const gender = createSignalObject("")
  const lastName = createSignalObject("")
  const nickName = createSignalObject("")
  const pictureErrorDetail = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const pictureStatus = createSignalObject<AccountPictureViewStatus>("idle")
  const pictureUrl = createSignalObject("")
  const preferredLanguage = createSignalObject("")
  const currentPassword = createSignalObject("")
  const newPassword = createSignalObject("")
  const confirmPassword = createSignalObject("")
  const passwordDialogOpen = createSignalObject(false)
  const passwordPolicy = createSignalObject<PasswordPolicy>(passwordPolicyDefaults)
  const deletionConfirmation = createSignalObject("")
  const deletionDialogOpen = createSignalObject(false)
  const deletionPending = createSignalObject(false)
  let deletionInFlight = false
  const deletionPendingSet = (value: boolean) => {
    deletionInFlight = value
    deletionPending.set(value)
  }
  const phoneAddDialogOpen = createSignalObject(false)
  const phoneCandidate = createSignalObject("")
  const phoneChallengeId = createSignalObject<string | undefined>(undefined)
  const phoneCode = createSignalObject("")
  const phoneErrorDetail = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const phoneStatus = createSignalObject<AccountPhoneViewStatus>("idle")
  const phoneValidationMessage = createSignalObject<string | undefined>(undefined)
  const emailAddDialogOpen = createSignalObject(false)
  const emailCandidate = createSignalObject("")
  const emailChallengeId = createSignalObject<string | undefined>(undefined)
  const emailToken = createSignalObject("")
  const emailErrorDetail = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const emailStatus = createSignalObject<AccountEmailViewStatus>("idle")
  const emailValidationMessage = createSignalObject<string | undefined>(undefined)
  const emailAddresses = createSignalObject<readonly UserEmailAddress[]>([])
  const emailActionId = createSignalObject<string | undefined>(undefined)
  const exportPending = createSignalObject(false)
  const exportErrorDetail = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const confirmation = confirmStateCreate()
  let loadGeneration = 0

  /**
   * Only a 401 with a session code ends the session. A wrong current password is also a 401 (`passwords.unauthorized`)
   * and must stay a refusal the user can correct.
   */
  const resultIsExpired = (result: {
    readonly code?: string
    readonly errorMessage: string
    readonly statusCode?: number
  }) =>
    result.statusCode === 401 &&
    (result.code === "sessions.unauthorized" || result.code === "sessions.authentication-required")
  /** Load failures and session expiry: these replace the page state. */
  const resultFail = (result: ResultErr) => {
    errorDetail.set(productionErrorDetailGet(result))
    status.set(resultIsExpired(result) ? "expired" : "error")
  }
  /** A refusal of an open dialog stays in that dialog; only a lost session moves the page to its expired state. */
  const dialogResultFail = (result: ResultErr) => {
    if (resultIsExpired(result)) return resultFail(result)
    errorDetail.set(productionErrorDetailGet(result))
  }
  const userApply = (nextUser: User) => {
    user.set(nextUser)
    if (!profileDialogOpen.get()) profileDraftReset(nextUser)
    pictureUrl.set(nextUser.profile.picture?.url ?? "")
  }
  const profileDraftReset = (nextUser: User) => {
    displayName.set(nextUser.profile.displayName ?? "")
    firstName.set(nextUser.profile.firstName ?? "")
    gender.set(nextUser.profile.gender ?? "")
    lastName.set(nextUser.profile.lastName ?? "")
    nickName.set(nextUser.profile.nickName ?? "")
    preferredLanguage.set(nextUser.profile.preferredLanguage ?? "")
  }
  const profileDialogOpenSet = (open: boolean) => {
    if (profileSaving.get()) return
    const currentUser = user.get()
    if (!open && currentUser !== undefined) profileDraftReset(currentUser)
    validationMessage.set(undefined)
    errorDetail.set(undefined)
    profileDialogOpen.set(open)
  }
  /** Mirrors the server validator so an unusable file never reaches the upload route. */
  const pictureFileValidate = (file: File) => {
    if (!(userPictureConstraints.contentTypes as readonly string[]).includes(file.type))
      return messageTranslate("account.profile.pictureTypeInvalid")
    if (file.size === 0 || file.size > userPictureConstraints.maximumBytes)
      return messageTranslate("account.profile.pictureTooLarge")
    return undefined
  }
  const pictureUpload = async (file: File) => {
    pictureErrorDetail.set(undefined)
    const invalid = pictureFileValidate(file)
    if (invalid !== undefined) {
      pictureErrorDetail.set({ message: invalid })
      pictureStatus.set("error")
      return
    }
    pictureStatus.set("uploading")
    const result = await options.adapter.profilePictureUpload(file)
    if (!result.success) {
      if (resultIsExpired(result)) return resultFail(result)
      pictureErrorDetail.set(productionErrorDetailGet(result))
      pictureStatus.set("error")
      return
    }
    userApply(result.data.user)
    pictureStatus.set("success")
  }
  const pictureRemove = async () => {
    if (
      !(await confirmation.confirm({
        acceptLabel: messageTranslate("account.profile.pictureRemove"),
        message: messageTranslate("account.profile.pictureRemove"),
      }))
    )
      return
    pictureErrorDetail.set(undefined)
    pictureStatus.set("removing")
    const result = await options.adapter.profilePictureRemove()
    if (!result.success) {
      if (resultIsExpired(result)) return resultFail(result)
      pictureErrorDetail.set(productionErrorDetailGet(result))
      pictureStatus.set("error")
      return
    }
    userApply(result.data.user)
    pictureStatus.set("success")
  }
  const exportDownload = async () => {
    if (exportPending.get()) return
    const fetcher = options.adapter.exportData
    if (fetcher === undefined) {
      exportErrorDetail.set({ message: messageTranslate("account.export.unavailable") })
      return
    }
    exportPending.set(true)
    exportErrorDetail.set(undefined)
    const result = await fetcher()
    exportPending.set(false)
    if (!result.success) {
      if (resultIsExpired(result)) return resultFail(result)
      exportErrorDetail.set(productionErrorDetailGet(result))
      return
    }
    accountExportFileDownload(result.data)
  }
  // A refetch of the same page kind (for example after saving a profile field) keeps the shown content in place
  // instead of swapping it for the loading panel; the first load of a page kind still shows loading. A revisit
  // restores the stored account content at once and refetches behind it. Every account write is a non-GET request,
  // which drops the stored snapshots, so a restored profile or address list never predates a change.
  const load = async (force = false) => {
    if (options.initialStatus === "loading" && !force) return
    const loadKind = kind()
    if (!pageReload.shows(loadKind)) {
      const snapshot = productionPageMemory.get<AccountMemorySnapshot>(loadKind, "")
      if (snapshot !== undefined) {
        userApply(snapshot.user)
        if (snapshot.emailAddresses !== undefined) emailAddresses.set([...snapshot.emailAddresses])
        pageReload.show(loadKind)
        status.set("ready")
      }
    }
    const attempt = pageReload.start(
      loadKind,
      status.get() === "ready" || status.get() === "success" || pageReload.shows(loadKind),
    )
    if (!attempt.keepContent) status.set("loading")
    errorDetail.set(undefined)
    try {
      await loadContent()
    } finally {
      attempt.finish(status.get() === "ready" || status.get() === "success")
    }
  }
  const loadContent = async () => {
    const loadGenerationSnapshot = ++loadGeneration
    const loadKind = kind()
    const userResult = await options.adapter.loadUser()
    if (loadGenerationSnapshot !== loadGeneration) return
    if (!userResult.success) return resultFail(userResult)
    userApply(userResult.data.user)
    // The email card is part of the standalone email page and of the workspace overview, so both
    // page kinds load the address list; the standalone profile page never shows it.
    if (loadKind === "email" || loadKind === "overview") {
      const addressResult = await options.adapter.emailAddressList()
      if (loadGenerationSnapshot !== loadGeneration) return
      if (!addressResult.success) return resultFail(addressResult)
      emailAddresses.set(addressResult.data.items)
    }
    if (loadGenerationSnapshot !== loadGeneration) return
    const loadedUser = user.get()
    const storesAddresses = loadKind === "email" || loadKind === "overview"
    phoneAddDialogOpen.set(false)
    phoneCandidate.set("")
    phoneChallengeId.set(undefined)
    phoneCode.set("")
    phoneErrorDetail.set(undefined)
    phoneValidationMessage.set(undefined)
    phoneStatus.set("idle")
    emailAddDialogOpen.set(false)
    emailCandidate.set("")
    emailChallengeId.set(undefined)
    emailToken.set("")
    emailErrorDetail.set(undefined)
    emailValidationMessage.set(undefined)
    emailStatus.set("idle")
    emailActionId.set(undefined)
    if (loadKind === "delete") deletionDialogOpenSet(false)
    status.set("ready")
    // Only the profile and the address list the page shows; recovery codes, MFA enrollment, and tokens never load here.
    if (loadedUser !== undefined)
      productionPageMemory.set(loadKind, "", {
        emailAddresses: storesAddresses ? emailAddresses.get() : undefined,
        user: loadedUser,
      } satisfies AccountMemorySnapshot)
  }
  const profileSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    validationMessage.set(undefined)
    if (displayName.get().trim().length === 0) {
      validationMessage.set(messageTranslate("account.profile.displayNameRequired"))
      return
    }
    // The picture is owned by the dedicated upload and removal endpoints, so it never travels with this patch.
    const profileInput = {
      displayName: displayName.get().trim(),
      firstName: firstName.get().trim() || null,
      gender: gender.get().trim() || null,
      lastName: lastName.get().trim() || null,
      nickName: nickName.get().trim() || null,
      preferredLanguage: preferredLanguage.get().trim() || null,
    }
    profileSaving.set(true)
    const result = await options.adapter.updateProfile(profileInput)
    profileSaving.set(false)
    if (!result.success) {
      if (resultIsExpired(result)) return resultFail(result)
      errorDetail.set(productionErrorDetailGet(result))
      return
    }
    userApply(result.data.user)
    profileDraftReset(result.data.user)
    profileDialogOpen.set(false)
    status.set("success")
  }
  let passwordPolicyLoading: Promise<void> | undefined
  // One fetch per page state; a failed fetch is retried on the next open or submit and meanwhile the
  // defaults apply (the server stays authoritative).
  const passwordPolicyEnsure = () => {
    passwordPolicyLoading ??= (async () => {
      const result = await options.adapter.passwordPolicy?.()
      if (result?.success) passwordPolicy.set(result.data)
      else if (result !== undefined) passwordPolicyLoading = undefined
    })()
    return passwordPolicyLoading
  }
  const passwordSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    validationMessage.set(undefined)
    errorDetail.set(undefined)
    await passwordPolicyEnsure()
    const policyMessage = passwordPolicyViolationMessageGet(newPassword.get(), passwordPolicy.get())
    if (policyMessage !== undefined) {
      validationMessage.set(policyMessage)
      return
    }
    if (newPassword.get() !== confirmPassword.get()) {
      validationMessage.set(messageTranslate("account.password.mismatch"))
      return
    }
    const current = currentPassword.get()
    const result = await options.adapter.updatePassword({
      ...(current.length > 0 ? { currentPassword: current } : {}),
      newPassword: newPassword.get(),
    })
    if (!result.success) {
      // The server only says that a rule was broken, not which; the client check above names the rule
      // whenever the policy it fetched is current.
      if (result.code === "passwords.invalid")
        return dialogResultFail({ ...result, errorMessage: messageTranslate("login.recovery.policyRejected") })
      return dialogResultFail(result)
    }
    currentPassword.set("")
    newPassword.set("")
    confirmPassword.set("")
    status.set("success")
    options.onPasswordChanged?.()
  }
  const passwordDialogOpenSet = (open: boolean) => {
    if (!open) {
      currentPassword.set("")
      newPassword.set("")
      confirmPassword.set("")
      errorDetail.set(undefined)
      validationMessage.set(undefined)
      status.set("ready")
    }
    if (open) void passwordPolicyEnsure()
    passwordDialogOpen.set(open)
  }
  const deletionDialogOpenSet = (open: boolean) => {
    if (deletionPending.get()) return
    if (!open) {
      deletionConfirmation.set("")
      validationMessage.set(undefined)
    }
    deletionDialogOpen.set(open)
  }
  const accountDelete = async (event: SubmitEvent) => {
    event.preventDefault()
    if (!deletionDialogOpen.get() || deletionInFlight || status.get() !== "ready") return
    validationMessage.set(undefined)
    errorDetail.set(undefined)
    if (deletionConfirmation.get() !== user.get()?.email) {
      validationMessage.set(messageTranslate("account.delete.emailMismatch"))
      return
    }
    deletionPendingSet(true)
    if (!(await confirmation.confirm(messageTranslate("account.delete.warning")))) {
      deletionPendingSet(false)
      return
    }
    // The dialog stays mounted while the request runs; a refusal is shown in it.
    const result = await options.adapter.deleteAccount()
    deletionPendingSet(false)
    if (!result.success) return dialogResultFail(result)
    userApply(result.data.user)
    deletionConfirmation.set("")
    deletionDialogOpen.set(false)
    status.set("success")
  }
  const phoneOperationPrepare = () => {
    phoneErrorDetail.set(undefined)
    phoneValidationMessage.set(undefined)
  }
  /**
   * The OTP channel is unavailable when no WhatsApp sender is configured or healthy.
   * The typed number is then stored unverified instead of being discarded, unless it
   * already matches the verified number, so the input survives and verification can
   * be retried once delivery recovers.
   */
  const phoneUnavailableNumberSave = async (unavailable: ResultErr) => {
    const current = user.get()
    const candidate = phoneCandidate.get()
    if (current?.phoneNumber !== candidate || current?.phoneNumberVerifiedAt === undefined) {
      const saved = await options.adapter.phoneNumberSave({ phoneNumber: candidate })
      if (!saved.success) {
        if (resultIsExpired(saved)) return resultFail(saved)
        phoneErrorDetail.set(productionErrorDetailGet(saved))
        phoneStatus.set("error")
        return
      }
      userApply(saved.data.user)
    }
    phoneErrorDetail.set(productionErrorDetailGet(unavailable))
    phoneStatus.set("error")
  }
  const phoneChangeStart = async (event: SubmitEvent) => {
    event.preventDefault()
    phoneOperationPrepare()
    const parsed = v.safeParse(whatsappOtpPhoneChangeStartRequestSchema, {
      phoneNumber: phoneCandidate.get().trim(),
    })
    if (!parsed.success) {
      phoneValidationMessage.set(messageTranslate("account.profile.phoneInvalid"))
      return
    }
    if (
      user.get()?.phoneNumber !== undefined &&
      !(await confirmation.confirm(messageTranslate("account.profile.phoneChange")))
    )
      return
    phoneCandidate.set(parsed.output.phoneNumber)
    phoneStatus.set("sending")
    const result = await options.adapter.phoneChangeStart(parsed.output)
    if (!result.success) {
      if (result.code === "whatsapp-otp.unavailable") return phoneUnavailableNumberSave(result)
      if (resultIsExpired(result)) return resultFail(result)
      phoneErrorDetail.set(productionErrorDetailGet(result))
      phoneStatus.set("error")
      return
    }
    phoneChallengeId.set(result.data.challengeId)
    phoneStatus.set("code")
  }
  const phoneChangeResend = async () => {
    const challengeId = phoneChallengeId.get()
    if (challengeId === undefined) return
    phoneOperationPrepare()
    phoneStatus.set("sending")
    const result = await options.adapter.phoneChangeResend({ challengeId, phoneNumber: phoneCandidate.get() })
    if (!result.success) {
      if (resultIsExpired(result)) return resultFail(result)
      phoneErrorDetail.set(productionErrorDetailGet(result))
      phoneStatus.set("error")
      return
    }
    phoneChallengeId.set(result.data.challengeId)
    phoneStatus.set("code")
  }
  const phoneChangeVerify = async (event: SubmitEvent) => {
    event.preventDefault()
    phoneOperationPrepare()
    const parsed = v.safeParse(whatsappOtpPhoneChangeVerifyRequestSchema, {
      challengeId: phoneChallengeId.get(),
      code: phoneCode.get().trim(),
      phoneNumber: phoneCandidate.get(),
    })
    if (!parsed.success) {
      phoneValidationMessage.set(messageTranslate("account.profile.phoneCodeInvalid"))
      return
    }
    phoneStatus.set("verifying")
    const result = await options.adapter.phoneChangeVerify(parsed.output)
    if (!result.success) {
      if (resultIsExpired(result)) return resultFail(result)
      phoneErrorDetail.set(productionErrorDetailGet(result))
      phoneStatus.set("error")
      return
    }
    userApply(result.data.user)
    phoneCandidate.set("")
    phoneChallengeId.set(undefined)
    phoneCode.set("")
    phoneStatus.set("success")
    phoneAddDialogOpen.set(false)
  }
  const phoneChangeCancel = () => {
    phoneChallengeId.set(undefined)
    phoneCode.set("")
    phoneOperationPrepare()
    phoneStatus.set("idle")
  }
  /**
   * Closing the dialog abandons any in-flight challenge but keeps the typed candidate
   * so the input is never lost; reopening restores the saved unverified number.
   */
  const phoneAddDialogOpenSet = (open: boolean) => {
    if (!open) {
      phoneChangeCancel()
    } else if (phoneCandidate.get() === "") {
      const current = user.get()
      if (current?.phoneNumber !== undefined && current?.phoneNumberVerifiedAt === undefined)
        phoneCandidate.set(current.phoneNumber)
    }
    phoneAddDialogOpen.set(open)
  }

  const emailOperationPrepare = () => {
    emailErrorDetail.set(undefined)
    emailValidationMessage.set(undefined)
  }
  const emailAddressAddStart = async (event: SubmitEvent) => {
    event.preventDefault()
    emailOperationPrepare()
    const parsed = v.safeParse(userEmailAddressAddStartRequestSchema, { email: emailCandidate.get().trim() })
    if (!parsed.success) {
      emailValidationMessage.set(messageTranslate("account.profile.emailInvalid"))
      return
    }
    emailCandidate.set(parsed.output.email)
    emailStatus.set("sending")
    const result = await options.adapter.emailAddressAddStart(parsed.output)
    if (!result.success) {
      if (resultIsExpired(result)) return resultFail(result)
      emailErrorDetail.set(productionErrorDetailGet(result))
      emailStatus.set("error")
      return
    }
    emailChallengeId.set(result.data.challengeId)
    emailToken.set(options.adapter.emailAddressAddDemoToken ?? "")
    emailStatus.set("code")
  }
  const emailAddressAddResend = async () => {
    const challengeId = emailChallengeId.get()
    if (challengeId === undefined) return
    emailOperationPrepare()
    emailStatus.set("sending")
    const result = await options.adapter.emailAddressAddResend({ challengeId, email: emailCandidate.get() })
    if (!result.success) {
      if (resultIsExpired(result)) return resultFail(result)
      emailErrorDetail.set(productionErrorDetailGet(result))
      emailStatus.set("error")
      return
    }
    emailChallengeId.set(result.data.challengeId)
    emailToken.set(options.adapter.emailAddressAddDemoToken ?? emailToken.get())
    emailStatus.set("code")
  }
  const emailAddressAddVerify = async (event: SubmitEvent) => {
    event.preventDefault()
    emailOperationPrepare()
    const parsed = v.safeParse(userEmailAddressAddVerifyRequestSchema, {
      challengeId: emailChallengeId.get(),
      token: emailToken.get().trim(),
    })
    if (!parsed.success) {
      emailValidationMessage.set(messageTranslate("account.profile.emailTokenInvalid"))
      return
    }
    emailStatus.set("verifying")
    const result = await options.adapter.emailAddressAddVerify(parsed.output)
    if (!result.success) {
      if (resultIsExpired(result)) return resultFail(result)
      emailErrorDetail.set(productionErrorDetailGet(result))
      emailStatus.set("error")
      return
    }
    emailAddresses.set([
      ...emailAddresses.get().filter((address) => address.id !== result.data.email.id),
      result.data.email,
    ])
    emailCandidate.set("")
    emailChallengeId.set(undefined)
    emailToken.set("")
    emailStatus.set("success")
    emailAddDialogOpen.set(false)
  }
  const emailAddressAddCancel = () => {
    emailCandidate.set("")
    emailChallengeId.set(undefined)
    emailToken.set("")
    emailOperationPrepare()
    emailStatus.set("idle")
  }
  /** Closing the dialog abandons any in-flight challenge so a reopened dialog starts clean. */
  const emailAddDialogOpenSet = (open: boolean) => {
    if (!open) emailAddressAddCancel()
    emailAddDialogOpen.set(open)
  }
  const emailAddressPrimarySet = async (emailId: string) => {
    const address = emailAddresses.get().find((candidate) => candidate.id === emailId)
    if (address === undefined || address.isPrimary || !address.verified) return
    emailOperationPrepare()
    emailActionId.set(emailId)
    emailStatus.set("sending")
    const result = await options.adapter.emailAddressPrimarySet(emailId)
    if (!result.success) {
      emailActionId.set(undefined)
      if (resultIsExpired(result)) return resultFail(result)
      emailErrorDetail.set(productionErrorDetailGet(result))
      emailStatus.set("error")
      return
    }
    emailAddresses.set(
      emailAddresses
        .get()
        .map((candidate) =>
          candidate.id === result.data.email.id ? result.data.email : { ...candidate, isPrimary: false },
        ),
    )
    const currentUser = user.get()
    if (currentUser !== undefined)
      userApply({
        ...currentUser,
        email: result.data.email.email,
        emailVerified: result.data.email.verified,
        ...(result.data.email.verifiedAt === null ? {} : { emailVerifiedAt: result.data.email.verifiedAt }),
      })
    emailActionId.set(undefined)
    emailStatus.set("success")
  }
  const emailAddressRemove = async (emailId: string) => {
    const address = emailAddresses.get().find((candidate) => candidate.id === emailId)
    if (address === undefined || address.isPrimary) return
    if (
      !(await confirmation.confirm({
        acceptLabel: messageTranslate("account.profile.emailRemove"),
        message: messageTranslate("account.profile.emailRemove"),
      }))
    )
      return
    emailOperationPrepare()
    emailActionId.set(emailId)
    emailStatus.set("sending")
    const result = await options.adapter.emailAddressRemove(emailId)
    if (!result.success) {
      emailActionId.set(undefined)
      if (resultIsExpired(result)) return resultFail(result)
      emailErrorDetail.set(productionErrorDetailGet(result))
      emailStatus.set("error")
      return
    }
    emailAddresses.set(emailAddresses.get().filter((candidate) => candidate.id !== emailId))
    emailActionId.set(undefined)
    emailStatus.set("success")
  }

  /**
   * Reopens the add-email dialog on its code step from a verification link (`?challengeId=…&token=…`) and removes the
   * parameters. The workspace mounts one page state per tile (password, delete, …); only a state that shows the
   * dialog may consume the link, otherwise the first tile to settle strips the query and the dialog never opens.
   */
  const emailVerificationLinkConsume = () => {
    if (typeof window === "undefined") return
    if (kind() !== "overview" && kind() !== "email") return
    const query = new URLSearchParams(window.location.search)
    const token = query.get("token")
    const challengeId = query.get("challengeId")
    if (token === null || challengeId === null) return
    const parsed = v.safeParse(userEmailAddressAddVerifyRequestSchema, { challengeId, token })
    if (!parsed.success) return
    emailChallengeId.set(parsed.output.challengeId)
    emailToken.set(parsed.output.token)
    emailStatus.set("code")
    // The verification link lands on the account page, so the add dialog reopens on its code step.
    emailAddDialogOpen.set(true)
    query.delete("challengeId")
    query.delete("token")
    const queryString = query.toString()
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${queryString.length === 0 ? "" : `?${queryString}`}${window.location.hash}`,
    )
  }
  onSettled(() => {
    void (async () => {
      await load()
      emailVerificationLinkConsume()
    })()
  })
  return {
    accountDelete,
    confirmation,
    confirmPassword,
    currentPassword,
    deletionConfirmation,
    deletionDialogOpen,
    deletionDialogOpenSet,
    deletionPending,
    displayName,
    emailAddDialogOpen,
    emailAddDialogOpenSet,
    emailCandidate,
    emailChallengeId,
    emailActionId,
    emailAddressAddCancel,
    emailAddressAddResend,
    emailAddressAddStart,
    emailAddressAddVerify,
    emailAddressPrimarySet,
    emailAddressRemove,
    emailAddresses,
    emailErrorDetail,
    emailStatus,
    emailToken,
    emailValidationMessage,
    emailVerificationLinkConsume,
    errorDetail,
    exportDownload,
    exportErrorDetail,
    exportPending,
    firstName,
    gender,
    lastName,
    load,
    newPassword,
    nickName,
    passwordSubmit,
    passwordDialogOpen,
    passwordDialogOpenSet,
    phoneAddDialogOpen,
    phoneAddDialogOpenSet,
    phoneCandidate,
    phoneChallengeId,
    phoneChangeCancel,
    phoneChangeResend,
    phoneChangeStart,
    phoneChangeVerify,
    phoneCode,
    phoneErrorDetail,
    phoneStatus,
    phoneValidationMessage,
    pictureErrorDetail,
    pictureRemove,
    pictureStatus,
    pictureUpload,
    pictureUrl,
    preferredLanguage,
    profileDialogOpen,
    profileDialogOpenSet,
    profileSaving,
    profileSubmit,
    status,
    user,
    validationMessage,
  }
}
