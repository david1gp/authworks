import { createEffect, onCleanup, onSettled, untrack } from "solid-js"
import * as v from "valibot"
import type { Result, ResultErr } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { englishCatalog } from "../../../ui/i18n/model/englishCatalog.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { emailOtpCodeNormalize } from "../../emailOtp/model/emailOtpCodeNormalize.js"
import { emailOtpResendCountdownGet } from "../../emailOtp/model/emailOtpResendCountdownGet.js"
import type { ExternalIdentityLoginStatus } from "../../externalIdentities/public/externalIdentityLoginStatusSchema.js"
import type { ExternalIdentityLoginSubroute } from "../../externalIdentities/public/externalIdentityLoginSubrouteSchema.js"
import { mfaCodeNormalize } from "../../mfa/model/mfaCodeNormalize.js"
import type { MfaFactor } from "../../mfa/model/mfaFactorSchema.js"
import type { MfaEmailOtpStage } from "../../mfa/ui/mfaEmailOtpStageSchema.js"
import type { PasskeyAuthenticationStatus } from "../../passkeys/public/passkeyAuthenticationStatusSchema.js"
import { passwordPolicyDefaults } from "../../passwords/public/passwordPolicyDefaults.js"
import type { PasswordPolicy } from "../../passwords/public/passwordPolicySchema.js"
import { passwordPolicyViolationMessageGet } from "../../passwords/ui/passwordPolicyViolationMessageGet.js"
import { userPhoneNumberSchema } from "../../users/public/userPhoneNumberSchema.js"
import { loginIdentifierNormalize } from "../model/loginIdentifierNormalize.js"
import { loginPreferenceLoad } from "../model/loginPreferenceLoad.js"
import { loginPreferenceSave } from "../model/loginPreferenceSave.js"
import type { LoginPreference } from "../model/loginPreferenceSchema.js"
import { loginPrimaryMethodsGet } from "../model/loginPrimaryMethodsGet.js"
import { loginProviderPathGet } from "../model/loginProviderPathGet.js"
import type { LoginRecentAccount } from "../model/loginRecentAccountSchema.js"
import { loginRetryAfterSecondsGet } from "../model/loginRetryAfterSecondsGet.js"
import { loginScreenPathGet } from "../model/loginScreenPathGet.js"
import type { LoginScreen } from "../model/loginScreenSchema.js"
import { loginServerErrorKeyGet } from "../model/loginServerErrorKeyGet.js"
import type { LoginAdapter, LoginAuthenticationOutcome, LoginDiscovery } from "./loginAdapter.js"
import type { LoginViewStatus } from "./loginViewStatusSchema.js"

type LoginPageStateOptions = {
  readonly adapter: LoginAdapter
  readonly basePath: string
  readonly clearToken?: () => void
  readonly defaultPreference?: () => LoginPreference
  readonly initialDiscovery?: () => LoginDiscovery | undefined
  readonly initialEmailOtpChallengeId?: () => string | undefined
  readonly initialEmailOtpNotice?: () => string | undefined
  readonly initialErrorMessage?: () => string | undefined
  readonly initialPasskeyStatus?: () => PasskeyAuthenticationStatus | undefined
  readonly initialMfaSetupUnavailable?: () => boolean
  readonly initialMfaChallengeToken?: () => string | undefined
  readonly initialProviderId?: () => string | undefined
  readonly initialProviderSubroute?: () => ExternalIdentityLoginSubroute | undefined
  readonly initialStatus?: () => LoginViewStatus | undefined
  /**
   * Set where second-factor screens only work with a challenge token, so that a screen without one (reload) offers
   * a restart. The demo pages open these screens directly and leave it unset.
   */
  readonly mfaChallengeRequired?: () => boolean
  readonly navigate: (path: string, navigateOptions?: { readonly replace: boolean }) => void
  readonly passwordChangeExpired?: () => boolean
  readonly recoveryToken?: () => string
  readonly recoveryRequestStep?: () => "loading" | "email" | "sent" | "fatal"
  readonly recoveryResetInitialStep?: () => "loading" | "ready" | "invalid-link" | "complete"
  readonly screen: () => LoginScreen
  readonly storage?: Storage
  readonly verificationToken?: () => string
}

/**
 * Shared hosted-login behaviour. Every production and demo page binds this factory to an adapter,
 * so screen transitions, validation, and error wording stay identical across both.
 */
export function loginPageStateCreate(options: LoginPageStateOptions) {
  const initialDiscovery = untrack(() => options.initialDiscovery?.())
  const initialStatus = untrack(() => options.initialStatus?.())
  const status = createSignalObject<LoginViewStatus>(initialStatus ?? "loading")
  let selectedScreen = untrack(options.screen)
  const activeScreen = createSignalObject<LoginScreen>(selectedScreen)
  const discovery = createSignalObject<LoginDiscovery | undefined>(initialDiscovery)
  const errorMessage = createSignalObject<string | undefined>(undefined)
  const validationMessage = createSignalObject<string | undefined>(undefined)
  const pending = createSignalObject(false)
  const identifier = createSignalObject("")
  const password = createSignalObject("")
  const revealPassword = createSignalObject(false)
  const rememberIdentifier = createSignalObject(false)
  const email = createSignalObject("")
  const phoneNumber = createSignalObject("")
  const code = createSignalObject("")
  const newPassword = createSignalObject("")
  const confirmPassword = createSignalObject("")
  const passwordPolicy = createSignalObject<PasswordPolicy>(passwordPolicyDefaults)
  // Identifier and user of the primary sign-in that required a rotation. The rotation endpoint is
  // unauthenticated, so it needs the outcome's user, and the re-login needs the same identifier.
  const forcedPasswordChange = createSignalObject<{ readonly identifier: string; readonly userId: string } | undefined>(
    undefined,
  )
  const recoveryResetStep = createSignalObject<"loading" | "ready" | "invalid-link" | "complete">(
    untrack(() => options.recoveryResetInitialStep?.() ?? "ready"),
  )
  const displayName = createSignalObject("")
  const userName = createSignalObject("")
  const challengeId = createSignalObject(untrack(() => options.initialEmailOtpChallengeId?.() ?? ""))
  const challengeToken = createSignalObject(untrack(() => options.initialMfaChallengeToken?.() ?? ""))
  // Factors the user may set up from the active enrollment challenge (required MFA, no enrolled factor). Defined
  // only while such a challenge is active: the enroll screen then lists just these, and setup runs token-scoped.
  const enrollmentFactors = createSignalObject<readonly MfaFactor[] | undefined>(
    untrack(() =>
      (options.initialMfaChallengeToken?.() ?? "").length > 0 && selectedScreen === "mfa-enroll"
        ? enrollmentFactorsSupported(undefined)
        : undefined,
    ),
  )
  // Second factors the server reports for the active challenge; `state` tracks the read of them.
  const challengeFactors = createSignalObject<{
    readonly factors: readonly MfaFactor[]
    readonly state: "loading" | "ready" | "expired" | "unavailable"
  }>({ factors: [], state: "loading" })
  const selectedProviderId = createSignalObject<string | undefined>(untrack(() => options.initialProviderId?.()))
  const resendAt = createSignalObject(0)
  const resendCountdown = createSignalObject(0)
  const emailOtpNotice = createSignalObject<string | undefined>(undefined)
  const recentAccounts = createSignalObject<readonly LoginRecentAccount[]>([])
  const totpSecret = createSignalObject<{ readonly enrollmentId: string; readonly secret: string } | undefined>(
    undefined,
  )
  const totpSetup = createSignalObject<
    { readonly enrollmentId: string; readonly otpauthUri: string; readonly secret: string } | undefined
  >(undefined)
  const providerStatus = createSignalObject<ExternalIdentityLoginStatus>(
    untrack(() => options.initialProviderSubroute?.() ?? "ready"),
  )
  const passkeyStatus = createSignalObject<PasskeyAuthenticationStatus>(
    untrack(() => options.initialPasskeyStatus?.()) ??
      (selectedScreen === "mfa-passkey" ? "mfa-continuation" : "ready"),
  )
  const mfaEmailOtpChallengeId = createSignalObject("")
  const mfaEmailOtpResendAt = createSignalObject(0)
  const mfaEmailOtpResendCountdown = createSignalObject(0)
  const mfaEmailOtpNotice = createSignalObject<string | undefined>(undefined)
  const whatsappOtpChallengeId = createSignalObject("")
  const whatsappOtpResendAt = createSignalObject(0)
  const whatsappOtpResendCountdown = createSignalObject(0)
  const whatsappOtpStartRetryAt = createSignalObject(0)
  const whatsappOtpStartRetryCountdown = createSignalObject(0)
  const whatsappOtpVerifyRetryAt = createSignalObject(0)
  const whatsappOtpVerifyRetryCountdown = createSignalObject(0)
  const whatsappAvailabilityRefreshVersion = createSignalObject(0)
  let whatsappAvailabilityRefreshing = false
  let whatsappRefreshVersion = 0
  const mfaSetupUnavailable = () => options.initialMfaSetupUnavailable?.() ?? false
  let identifierInput: HTMLInputElement | undefined
  let passwordInput: HTMLInputElement | undefined
  let emailOtpEmailInput: HTMLInputElement | undefined
  let emailOtpCodeInput: HTMLInputElement | undefined
  let whatsappOtpPhoneInput: HTMLInputElement | undefined
  let whatsappOtpCodeInput: HTMLInputElement | undefined
  let preferenceOrganizationId: string | undefined
  let preferenceTimer: ReturnType<typeof setTimeout> | undefined
  let preferenceIdleCallback: number | undefined
  let resendTimer: ReturnType<typeof setTimeout> | undefined
  let mfaEmailOtpResendTimer: ReturnType<typeof setTimeout> | undefined
  let whatsappOtpResendTimer: ReturnType<typeof setTimeout> | undefined
  let whatsappOtpStartRetryTimer: ReturnType<typeof setTimeout> | undefined
  let whatsappOtpVerifyRetryTimer: ReturnType<typeof setTimeout> | undefined
  let lifecycleHeading: HTMLHeadingElement | undefined
  let requestedScreen: LoginScreen | undefined
  let synchronizedRouteScreen = selectedScreen
  let screenFocusRequest = 0
  let lifecycleHeadingFocusRequest = 0

  const preferenceStorage = () => {
    if (options.storage !== undefined) return options.storage
    if (typeof localStorage === "undefined") return undefined
    return localStorage
  }
  const preferenceCancel = () => {
    if (preferenceTimer !== undefined) {
      clearTimeout(preferenceTimer)
      preferenceTimer = undefined
    }
    if (preferenceIdleCallback !== undefined && typeof window !== "undefined" && "cancelIdleCallback" in window) {
      window.cancelIdleCallback(preferenceIdleCallback)
      preferenceIdleCallback = undefined
    }
  }
  const preferenceValue = (): LoginPreference => {
    const normalizedIdentifier = loginIdentifierNormalize(identifier.get())
    const normalizedEmail = loginIdentifierNormalize(email.get())
    return {
      ...(rememberIdentifier.get() && normalizedEmail.length > 0 ? { email: normalizedEmail } : {}),
      ...(rememberIdentifier.get() && normalizedIdentifier.length > 0 ? { identifier: normalizedIdentifier } : {}),
      rememberIdentifier: rememberIdentifier.get(),
      updatedAt: Date.now(),
      version: 1,
    }
  }
  const preferenceSaveNow = () => {
    const storage = preferenceStorage()
    if (storage === undefined || preferenceOrganizationId === undefined) return
    loginPreferenceSave(storage, preferenceOrganizationId, preferenceValue())
  }
  const preferenceSchedule = () => {
    preferenceCancel()
    preferenceTimer = setTimeout(() => {
      preferenceTimer = undefined
      const save = () => {
        preferenceIdleCallback = undefined
        preferenceSaveNow()
      }
      if (typeof window !== "undefined" && "requestIdleCallback" in window) {
        preferenceIdleCallback = window.requestIdleCallback(save, { timeout: 500 })
        return
      }
      save()
    }, 180)
  }
  const preferenceLoad = (organizationId: string) => {
    if (preferenceOrganizationId === organizationId) return
    preferenceOrganizationId = organizationId
    const storage = preferenceStorage()
    if (storage !== undefined) {
      const loaded = loginPreferenceLoad(storage, organizationId)
      if (loaded.success && loaded.data !== undefined) {
        rememberIdentifier.set(loaded.data.rememberIdentifier)
        if (identifier.get().length === 0 && loaded.data.identifier !== undefined)
          identifier.set(loaded.data.identifier)
        if (email.get().length === 0 && (options.screen() === "email-otp" || options.screen() === "email-otp-code"))
          email.set(loaded.data.email ?? loaded.data.identifier ?? "")
        return
      }
    }
    const defaultPreference = options.defaultPreference?.()
    if (defaultPreference === undefined) return
    rememberIdentifier.set(defaultPreference.rememberIdentifier)
    if (identifier.get().length === 0 && defaultPreference.identifier !== undefined)
      identifier.set(defaultPreference.identifier)
    if (email.get().length === 0 && (options.screen() === "email-otp" || options.screen() === "email-otp-code"))
      email.set(defaultPreference.email ?? defaultPreference.identifier ?? "")
  }
  onCleanup(preferenceCancel)

  const resendTimerStop = () => {
    if (resendTimer === undefined) return
    clearTimeout(resendTimer)
    resendTimer = undefined
  }
  const resendCountdownUpdate = (retryAt = resendAt.get()) => {
    resendTimerStop()
    const remaining = emailOtpResendCountdownGet(retryAt)
    resendCountdown.set(remaining)
    if (remaining > 0) resendTimer = setTimeout(resendCountdownUpdate, 1_000)
  }
  const resendAtSet = (nextRetryAt: number) => {
    resendAt.set(nextRetryAt)
    resendCountdownUpdate(nextRetryAt)
  }

  const mfaEmailOtpResendTimerStop = () => {
    if (mfaEmailOtpResendTimer === undefined) return
    clearTimeout(mfaEmailOtpResendTimer)
    mfaEmailOtpResendTimer = undefined
  }
  const mfaEmailOtpResendCountdownUpdate = (retryAt = mfaEmailOtpResendAt.get()) => {
    mfaEmailOtpResendTimerStop()
    const remaining = emailOtpResendCountdownGet(retryAt)
    mfaEmailOtpResendCountdown.set(remaining)
    if (remaining > 0) mfaEmailOtpResendTimer = setTimeout(mfaEmailOtpResendCountdownUpdate, 1_000)
  }
  const mfaEmailOtpResendAtSet = (nextRetryAt: number) => {
    mfaEmailOtpResendAt.set(nextRetryAt)
    mfaEmailOtpResendCountdownUpdate(nextRetryAt)
  }

  const whatsappOtpResendTimerStop = () => {
    if (whatsappOtpResendTimer === undefined) return
    clearTimeout(whatsappOtpResendTimer)
    whatsappOtpResendTimer = undefined
  }
  const whatsappOtpResendCountdownUpdate = (retryAt = whatsappOtpResendAt.get()) => {
    whatsappOtpResendTimerStop()
    const remaining = emailOtpResendCountdownGet(retryAt)
    whatsappOtpResendCountdown.set(remaining)
    if (remaining > 0) whatsappOtpResendTimer = setTimeout(whatsappOtpResendCountdownUpdate, 1_000)
  }
  const whatsappOtpResendAtSet = (nextRetryAt: number) => {
    whatsappOtpResendAt.set(nextRetryAt)
    whatsappOtpResendCountdownUpdate(nextRetryAt)
  }
  const whatsappOtpStartRetryTimerStop = () => {
    if (whatsappOtpStartRetryTimer === undefined) return
    clearTimeout(whatsappOtpStartRetryTimer)
    whatsappOtpStartRetryTimer = undefined
  }
  const whatsappOtpStartRetryCountdownUpdate = (retryAt = whatsappOtpStartRetryAt.get()) => {
    whatsappOtpStartRetryTimerStop()
    const remaining = emailOtpResendCountdownGet(retryAt)
    whatsappOtpStartRetryCountdown.set(remaining)
    if (remaining > 0) whatsappOtpStartRetryTimer = setTimeout(whatsappOtpStartRetryCountdownUpdate, 1_000)
  }
  const whatsappOtpStartRetryAtSet = (nextRetryAt: number) => {
    whatsappOtpStartRetryAt.set(nextRetryAt)
    whatsappOtpStartRetryCountdownUpdate(nextRetryAt)
  }
  const whatsappOtpVerifyRetryTimerStop = () => {
    if (whatsappOtpVerifyRetryTimer === undefined) return
    clearTimeout(whatsappOtpVerifyRetryTimer)
    whatsappOtpVerifyRetryTimer = undefined
  }
  const whatsappOtpVerifyRetryCountdownUpdate = (retryAt = whatsappOtpVerifyRetryAt.get()) => {
    whatsappOtpVerifyRetryTimerStop()
    const remaining = emailOtpResendCountdownGet(retryAt)
    whatsappOtpVerifyRetryCountdown.set(remaining)
    if (remaining > 0) whatsappOtpVerifyRetryTimer = setTimeout(whatsappOtpVerifyRetryCountdownUpdate, 1_000)
  }
  const whatsappOtpVerifyRetryAtSet = (nextRetryAt: number) => {
    whatsappOtpVerifyRetryAt.set(nextRetryAt)
    whatsappOtpVerifyRetryCountdownUpdate(nextRetryAt)
  }

  // Values of one sign-in must not reach the next one, which may belong to another account. "/login/*" is one
  // page, so they are dropped when the sign-in is left: for the account choice or out of its later steps.
  const signInForget = (previous: LoginScreen, next: LoginScreen) => {
    const accountChoice = next === "chooser" || next === "recent-accounts"
    if (!accountChoice && !(signInStepScreens.has(previous) && !signInStepScreens.has(next))) return
    password.set("")
    newPassword.set("")
    confirmPassword.set("")
    code.set("")
    challengeToken.set("")
    challengeId.set("")
    mfaEmailOtpChallengeId.set("")
    whatsappOtpChallengeId.set("")
    totpSecret.set(undefined)
    totpSetup.set(undefined)
    forcedPasswordChange.set(undefined)
  }

  const go = (screen: LoginScreen, refreshChooser = true, replace = false) => {
    const previousScreen = selectedScreen
    selectedScreen = screen
    requestedScreen = screen === synchronizedRouteScreen ? undefined : screen
    activeScreen.set(screen)
    errorMessage.set(undefined)
    validationMessage.set(undefined)
    code.set("")
    signInForget(previousScreen, screen)
    emailOtpNotice.set(undefined)
    mfaEmailOtpNotice.set(undefined)
    if (screen === "provider") providerStatus.set(options.initialProviderSubroute?.() ?? "ready")
    if (screen === "passkey") passkeyStatus.set("ready")
    if (screen === "mfa-passkey") passkeyStatus.set("mfa-continuation")
    const selectedProvider = selectedProviderId.get()
    options.navigate(
      screen === "provider" && selectedProvider !== undefined
        ? loginProviderPathGet(selectedProvider, options.basePath)
        : loginScreenPathGet(screen, options.basePath),
      ...(replace ? [{ replace: true }] : []),
    )
    if (refreshChooser && screen === "chooser" && previousScreen !== "chooser") void loadForced()
  }
  const fail = (message: string) => {
    errorMessage.set(message)
    status.set("ready")
    pending.set(false)
  }
  const invalid = (message: string) => {
    validationMessage.set(message)
    pending.set(false)
  }
  const serverErrorMessage = (result: ResultErr) => {
    const key = loginServerErrorKeyGet(result.code)
    return key === undefined ? undefined : messageTranslate(key)
  }
  const passwordPolicyLoad = async () => {
    const policy = await options.adapter.passwordPolicy()
    passwordPolicy.set(policy.success ? policy.data : passwordPolicyDefaults)
  }
  const passwordPolicyMessage = (password: string) => passwordPolicyViolationMessageGet(password, passwordPolicy.get())
  // `passwords.invalid` is also returned for verification-token and registration request errors, so
  // it is only read as a policy rejection inside the password-setting submits that use this.
  const passwordSetFailureMessage = (result: ResultErr) =>
    result.code === "passwords.invalid" ? messageTranslate("login.recovery.policyRejected") : undefined
  // `email-otp.invalid` is ambiguous on the start request, but on code verification it is always a wrong,
  // expired, or already used code.
  const emailOtpVerifyFailureMessage = (result: ResultErr) =>
    result.code === "email-otp.invalid" ? messageTranslate("login.error.codeInvalid") : undefined
  const run = async <T>(
    operation: () => Promise<Result<T>>,
    failureMessage?: (result: ResultErr) => string | undefined,
  ) => {
    pending.set(true)
    errorMessage.set(undefined)
    validationMessage.set(undefined)
    const result = await operation()
    pending.set(false)
    if (!result.success) {
      fail(
        failureMessage?.(result) ??
          serverErrorMessage(result) ??
          result.errorMessage ??
          messageTranslate("common.error"),
      )
      return undefined
    }
    return result.data as T
  }
  const interactionContinue = () => {
    status.set("continuing")
    pending.set(false)
    options.adapter.interactionResume()
  }
  const passkeyFailureMessage = (result: ResultErr) => {
    const currentStatus = passkeyStatus.get()
    if (currentStatus === "permission-denied") return messageTranslate("login.passkey.permissionDenied")
    if (currentStatus !== "ceremony-failure") return undefined
    return messageTranslate(
      result.errorMessage === englishCatalog["login.passkey.canceled"]
        ? "login.passkey.canceled"
        : "login.passkey.ceremonyFailure",
    )
  }

  const authenticationApply = (outcome: LoginAuthenticationOutcome, identifier?: string) => {
    // A forced rotation outranks second-factor selection: the password must change before the
    // interaction can resume, and any pending challenge token is kept for the MFA step after it.
    if (outcome.challenge !== undefined) challengeToken.set(outcome.challenge.token)
    if (outcome.passwordChangeRequired === true) {
      if (identifier !== undefined) forcedPasswordChange.set({ identifier, userId: outcome.userId })
      go("password-change-required")
      return
    }
    if (outcome.challenge !== undefined) {
      if (outcome.challenge.challenge.purpose === "enroll") {
        // Required MFA without an enrolled factor: no session exists yet, so set a factor up first.
        enrollmentFactors.set(enrollmentFactorsSupported(outcome.challenge.challenge.availableFactors))
        go("mfa-enroll")
        return
      }
      enrollmentFactors.set(undefined)
      challengeFactors.set({ factors: [], state: "loading" })
      go("mfa")
      return
    }
    interactionContinue()
  }

  const load = async (force = false) => {
    const alreadyDiscovered = discovery.get()
    if (alreadyDiscovered !== undefined && !force) {
      status.set("ready")
      preferenceLoad(alreadyDiscovered.organization.id)
      void passwordPolicyLoad()
      errorMessage.set(options.initialErrorMessage?.())
      emailOtpNotice.set(options.initialEmailOtpNotice?.())
      await recentAccountsLoad()
      return
    }
    if (alreadyDiscovered === undefined) status.set("loading")
    errorMessage.set(undefined)
    const result = await options.adapter.discover()
    if (!result.success) {
      if (alreadyDiscovered !== undefined) {
        status.set("ready")
        return
      }
      errorMessage.set(result.errorMessage)
      status.set("fatal")
      return
    }
    discovery.set(result.data)
    preferenceLoad(result.data.organization.id)
    void passwordPolicyLoad()
    errorMessage.set(options.initialErrorMessage?.())
    emailOtpNotice.set(options.initialEmailOtpNotice?.())
    status.set("ready")
    await recentAccountsLoad()
  }
  let recentAccountsRequest = 0
  // A remembered account resumes its session, which cannot complete a request that needs a new sign-in. So they
  // are offered only once the server has said that it does not; a later load outdates an open answer.
  const recentAccountsLoad = async () => {
    const request = ++recentAccountsRequest
    const recent = await options.adapter.recentAccounts()
    if (!recent.success || request !== recentAccountsRequest) return
    if (recent.data.length > 0 && options.adapter.interactionSignInRequired !== undefined) {
      const required = await options.adapter.interactionSignInRequired()
      if (request !== recentAccountsRequest) return
      if (!required.success || required.data) return recentAccounts.set([])
    }
    recentAccounts.set(recent.data)
  }

  let forcedLoadPromise: Promise<void> | undefined
  const loadForced = () => {
    if (forcedLoadPromise !== undefined) return forcedLoadPromise
    const promise = load(true)
    forcedLoadPromise = promise
    void promise.then(
      () => {
        if (forcedLoadPromise === promise) forcedLoadPromise = undefined
      },
      () => {
        if (forcedLoadPromise === promise) forcedLoadPromise = undefined
      },
    )
    return promise
  }
  const whatsappAvailabilityRefresh = () => {
    if (whatsappAvailabilityRefreshing) return
    whatsappAvailabilityRefreshing = true
    const complete = () => {
      whatsappAvailabilityRefreshing = false
      whatsappAvailabilityRefreshVersion.set(++whatsappRefreshVersion)
    }
    void loadForced().then(complete, complete)
  }

  const passwordSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    errorMessage.set(undefined)
    validationMessage.set(undefined)
    const normalizedIdentifier = loginIdentifierNormalize(identifier.get())
    identifier.set(normalizedIdentifier)
    if (normalizedIdentifier.length === 0) {
      invalid(messageTranslate("login.error.identifierRequired"))
      queueMicrotask(() => identifierInput?.focus())
      return
    }
    if (password.get().length === 0) {
      invalid(messageTranslate("login.error.passwordRequired"))
      queueMicrotask(() => passwordInput?.focus())
      return
    }
    const submittedPassword = password.get()
    preferenceSchedule()
    const outcome = await run(() => options.adapter.passwordLogin(normalizedIdentifier, submittedPassword))
    // The password stays in the field after a failed attempt so the user can correct it.
    if (outcome === undefined) {
      queueMicrotask(() => passwordInput?.focus())
      return
    }
    password.set("")
    authenticationApply(outcome, normalizedIdentifier)
  }
  const passwordChangeSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    const forced = forcedPasswordChange.get()
    if (forced === undefined) {
      // Reached without a primary sign-in in this page (reload or direct link): sign in again first.
      go("password")
      return
    }
    if (password.get().length === 0) return invalid(messageTranslate("login.password.currentRequired"))
    if (newPassword.get().length === 0) return invalid(messageTranslate("login.error.newPasswordRequired"))
    const policyMessage = passwordPolicyMessage(newPassword.get())
    if (policyMessage !== undefined) return invalid(policyMessage)
    if (newPassword.get() !== confirmPassword.get()) return invalid(messageTranslate("login.error.passwordMismatch"))
    const submittedCurrentPassword = password.get()
    const submittedNewPassword = newPassword.get()
    const changed = await run(
      () => options.adapter.passwordChange(forced.userId, submittedCurrentPassword, submittedNewPassword),
      passwordSetFailureMessage,
    )
    if (changed === undefined) return
    password.set("")
    newPassword.set("")
    confirmPassword.set("")
    // The rotation starts no session. Signing in again with the new password runs the normal session
    // and second-factor branching, so the pending interaction continues from that outcome.
    const outcome = await run(() => options.adapter.passwordLogin(forced.identifier, submittedNewPassword))
    forcedPasswordChange.set(undefined)
    if (outcome === undefined) {
      const message = errorMessage.get()
      go("password")
      errorMessage.set(message)
      return
    }
    authenticationApply(outcome, forced.identifier)
  }
  const registerSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (!email.get().includes("@")) return invalid(messageTranslate("login.error.emailRequired"))
    if (displayName.get().trim().length === 0) return invalid(messageTranslate("login.error.nameRequired"))
    const policyMessage = passwordPolicyMessage(newPassword.get())
    if (policyMessage !== undefined) return invalid(policyMessage)
    if (newPassword.get() !== confirmPassword.get()) return invalid(messageTranslate("login.error.passwordMismatch"))
    const registered = await run(() =>
      options.adapter.register({
        displayName: displayName.get().trim(),
        email: email.get().trim(),
        password: newPassword.get(),
        userName: userName.get().trim().length === 0 ? email.get().trim() : userName.get().trim(),
      }),
    )
    if (registered !== undefined) go("register-done")
  }
  const verifyEmailSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    const token = options.verificationToken?.() ?? ""
    if (token.length === 0) return invalid(messageTranslate("login.error.tokenMissing"))
    const verified = await run(
      () => options.adapter.verifyEmail(token),
      // The server's raw "token is invalid" text is not localized; a bad or old link gets the catalog message.
      (result) => (result.code === "passwords.invalid" ? messageTranslate("login.verify.invalidLink") : undefined),
    )
    if (verified !== undefined) {
      options.clearToken?.()
      email.set(verified.email)
      status.set("verified")
    }
  }
  const emailOtpSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    errorMessage.set(undefined)
    validationMessage.set(undefined)
    emailOtpNotice.set(undefined)
    if (options.screen() === "email-otp") {
      const normalizedEmail = loginIdentifierNormalize(email.get())
      email.set(normalizedEmail)
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))
        return invalid(messageTranslate("login.error.emailRequired"))
      // The reference persists a changed remembered email before starting the request. Keep this
      // organization-scoped write at the same interaction point so a fast demo transition cannot
      // outrun the debounced preference enhancement.
      preferenceSaveNow()
      const started = await run(() => options.adapter.emailOtpStart(normalizedEmail))
      if (started === undefined) {
        queueMicrotask(() => emailOtpEmailInput?.focus())
        return
      }
      challengeId.set(started.challengeId)
      resendAtSet(started.retryAt)
      go("email-otp-code")
      emailOtpNotice.set(messageTranslate("login.emailOtp.resent"))
      queueMicrotask(() => emailOtpCodeInput?.focus())
      return
    }
    if (challengeId.get().length === 0) {
      // The code step was opened directly, so no challenge exists for this browser yet.
      go("email-otp")
      return
    }
    if (!/^\d{6}$/.test(code.get())) {
      invalid(messageTranslate("login.error.codeRequired"))
      queueMicrotask(() => emailOtpCodeInput?.focus())
      return
    }
    const submittedCode = code.get()
    code.set("")
    const outcome = await run(
      () => options.adapter.emailOtpVerify(challengeId.get(), submittedCode),
      emailOtpVerifyFailureMessage,
    )
    if (outcome === undefined) {
      queueMicrotask(() => emailOtpCodeInput?.focus())
      return
    }
    authenticationApply(outcome)
  }
  const emailOtpResend = async () => {
    if (!emailOtpResendAllowed()) return
    errorMessage.set(undefined)
    validationMessage.set(undefined)
    emailOtpNotice.set(undefined)
    const started = await run(() => options.adapter.emailOtpStart(loginIdentifierNormalize(email.get())))
    if (started === undefined) {
      queueMicrotask(() => emailOtpCodeInput?.focus())
      return
    }
    challengeId.set(started.challengeId)
    resendAtSet(started.retryAt)
    emailOtpNotice.set(messageTranslate("login.emailOtp.resent"))
    queueMicrotask(() => emailOtpCodeInput?.focus())
  }
  // A challenge opened from the emailed link has no email typed in this browser, so resend stays off until one is known.
  const emailOtpResendAllowed = () =>
    challengeId.get().length > 0 && email.get().length > 0 && resendCountdown.get() === 0 && !pending.get()
  const whatsappOtpPhoneNumberValid = () => v.safeParse(userPhoneNumberSchema, phoneNumber.get().trim()).success
  const whatsappOtpCodeValid = () => /^\d{6}$/.test(code.get())
  const whatsappOtpStartAllowed = () => whatsappOtpStartRetryCountdown.get() === 0 && !pending.get()
  const whatsappOtpVerifyAllowed = () => whatsappOtpVerifyRetryCountdown.get() === 0 && !pending.get()
  const whatsappOtpRateLimitRetryAtSet = (result: ResultErr, retryAtSet: (nextRetryAt: number) => void) => {
    const rateLimited =
      result.statusCode === 429 ||
      result.code === "platform.rate-limited" ||
      result.code === "whatsapp-otp.rate-limited"
    if (!rateLimited) return
    const retryAfterSeconds = loginRetryAfterSecondsGet(result)
    if (retryAfterSeconds !== undefined) retryAtSet(Date.now() + retryAfterSeconds * 1_000)
  }
  const whatsappOtpSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (options.screen() === "whatsapp-otp" && !whatsappOtpStartAllowed()) return
    if (options.screen() === "whatsapp-otp-code" && !whatsappOtpVerifyAllowed()) return
    errorMessage.set(undefined)
    validationMessage.set(undefined)
    if (options.screen() === "whatsapp-otp") {
      const parsedPhoneNumber = v.safeParse(userPhoneNumberSchema, phoneNumber.get().trim())
      if (!parsedPhoneNumber.success) {
        invalid(messageTranslate("login.whatsappOtp.phoneInvalid"))
        queueMicrotask(() => whatsappOtpPhoneInput?.focus())
        return
      }
      phoneNumber.set(parsedPhoneNumber.output)
      const start = options.adapter.whatsappOtpStart
      if (start === undefined) {
        fail(messageTranslate("common.error"))
        return
      }
      const started = await run(
        () => start(parsedPhoneNumber.output),
        (result) => {
          whatsappOtpRateLimitRetryAtSet(result, whatsappOtpStartRetryAtSet)
          return undefined
        },
      )
      if (started === undefined) {
        queueMicrotask(() => whatsappOtpPhoneInput?.focus())
        return
      }
      whatsappOtpChallengeId.set(started.challengeId)
      whatsappOtpStartRetryAtSet(0)
      whatsappOtpResendAtSet(started.retryAt)
      go("whatsapp-otp-code")
      queueMicrotask(() => whatsappOtpCodeInput?.focus())
      return
    }
    if (whatsappOtpChallengeId.get().length === 0) {
      go("whatsapp-otp")
      return
    }
    const normalizedCode = code.get().replace(/\D/g, "").slice(0, 6)
    code.set(normalizedCode)
    if (!/^\d{6}$/.test(normalizedCode)) {
      invalid(messageTranslate("login.error.codeRequired"))
      queueMicrotask(() => whatsappOtpCodeInput?.focus())
      return
    }
    const verify = options.adapter.whatsappOtpVerify
    if (verify === undefined) {
      fail(messageTranslate("common.error"))
      return
    }
    const submittedCode = normalizedCode
    const outcome = await run(
      () => verify(whatsappOtpChallengeId.get(), submittedCode),
      (result) => {
        whatsappOtpRateLimitRetryAtSet(result, whatsappOtpVerifyRetryAtSet)
        return undefined
      },
    )
    if (outcome === undefined) {
      queueMicrotask(() => whatsappOtpCodeInput?.focus())
      return
    }
    code.set("")
    whatsappOtpVerifyRetryAtSet(0)
    authenticationApply(outcome)
  }
  const whatsappOtpResendAllowed = () =>
    whatsappOtpChallengeId.get().length > 0 && whatsappOtpResendCountdown.get() === 0 && !pending.get()
  const whatsappOtpResend = async () => {
    if (!whatsappOtpResendAllowed()) return
    errorMessage.set(undefined)
    validationMessage.set(undefined)
    const resend = options.adapter.whatsappOtpResend
    if (resend === undefined) {
      fail(messageTranslate("common.error"))
      return
    }
    const started = await run(
      () => resend(whatsappOtpChallengeId.get()),
      (result) => {
        whatsappOtpRateLimitRetryAtSet(result, whatsappOtpResendAtSet)
        return undefined
      },
    )
    if (started === undefined) {
      queueMicrotask(() => whatsappOtpCodeInput?.focus())
      return
    }
    code.set("")
    whatsappOtpChallengeId.set(started.challengeId)
    whatsappOtpResendAtSet(started.retryAt)
    queueMicrotask(() => whatsappOtpCodeInput?.focus())
  }
  const mfaSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (options.screen() === "mfa-email-otp-code") return mfaEmailOtpSubmit(event)
    const kind = options.screen() === "mfa-recovery-code" ? "recovery_code" : "totp"
    const value = mfaCodeNormalize(kind, code.get())
    code.set(value)
    const recovery = options.screen() === "mfa-recovery-code"
    if (recovery ? !/^[A-Z0-9-]{8,64}$/.test(value) : !/^\d{6}$/.test(value))
      return invalid(messageTranslate(recovery ? "login.error.recoveryCodeRequired" : "login.error.codeRequired"))
    const outcome = await run(() => options.adapter.mfaComplete(challengeToken.get(), value))
    if (outcome !== undefined) interactionContinue()
  }
  const totpEnrollStart = async () => {
    if (mfaSetupUnavailable()) return fail(messageTranslate("login.totpEnroll.unavailableDescription"))
    const started = await run(() => options.adapter.mfaTotpEnrollStart())
    if (started === undefined) return
    totpSecret.set({ enrollmentId: started.enrollment.id, secret: started.secret })
    totpSetup.set({ enrollmentId: started.enrollment.id, otpauthUri: started.otpauthUri, secret: started.secret })
  }
  const totpEnrollSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    const setup = totpSecret.get()
    if (setup === undefined) return invalid(messageTranslate("login.error.enrollmentMissing"))
    const value = mfaCodeNormalize("totp", code.get())
    code.set(value)
    if (!/^\d{6}$/.test(value)) return invalid(messageTranslate("login.error.codeRequired"))
    const confirmed = await run(() => options.adapter.mfaTotpEnrollConfirm(setup.enrollmentId, value))
    if (confirmed !== undefined) interactionContinue()
  }
  const mfaEmailOtpStart = async (enrollment: boolean) => {
    const operation = enrollment ? options.adapter.mfaEmailOtpEnroll : options.adapter.mfaEmailOtpStart
    if (operation === undefined) {
      fail(messageTranslate("login.mfa.emailOtpUnavailableNotice"))
      return
    }
    const started = await run(operation)
    if (started === undefined) return
    mfaEmailOtpChallengeId.set(started.challengeId)
    mfaEmailOtpResendAtSet(started.retryAt)
    go("mfa-email-otp-code")
    mfaEmailOtpNotice.set(messageTranslate(enrollment ? "login.mfa.emailOtpEnrollSent" : "login.mfa.emailOtpSent"))
  }
  const mfaEmailOtpSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (mfaEmailOtpChallengeId.get().length === 0) {
      go("mfa-email-otp")
      return
    }
    const value = mfaCodeNormalize("email_otp", code.get())
    code.set(value)
    if (!/^\d{6}$/.test(value)) return invalid(messageTranslate("login.error.codeRequired"))
    const verify = options.adapter.mfaEmailOtpVerify
    if (verify === undefined) {
      fail(messageTranslate("login.mfa.emailOtpUnavailableNotice"))
      return
    }
    const outcome = await run(() => verify(mfaEmailOtpChallengeId.get(), value))
    if (outcome !== undefined) interactionContinue()
  }
  const mfaEmailOtpResend = async () => {
    const resend = options.adapter.mfaEmailOtpResend
    if (resend === undefined || mfaEmailOtpChallengeId.get().length === 0 || mfaEmailOtpResendCountdown.get() > 0)
      return
    code.set("")
    const started = await run(() => resend(mfaEmailOtpChallengeId.get()))
    if (started === undefined) return
    mfaEmailOtpChallengeId.set(started.challengeId)
    mfaEmailOtpResendAtSet(started.retryAt)
    mfaEmailOtpNotice.set(messageTranslate("login.mfa.emailOtpResent"))
  }
  const mfaPasskeyAuthenticate = async () => {
    const authenticate = options.adapter.mfaPasskeyAuthenticate
    if (authenticate === undefined) {
      passkeyStatus.set("unsupported")
      fail(messageTranslate("login.mfa.passkeyUnavailableNotice"))
      return
    }
    passkeyStatus.set("pending")
    const outcome = await run(() => authenticate({ statusSet: passkeyStatus.set }), passkeyFailureMessage)
    if (outcome === undefined) {
      if (passkeyStatus.get() === "pending" || passkeyStatus.get() === "ready") passkeyStatus.set("failure")
      return
    }
    interactionContinue()
  }
  const mfaEmailOtpEnroll = () => mfaEmailOtpStart(true)
  const mfaMode = () => {
    const screen = options.screen()
    if (screen === "mfa-loading") return "loading" as const
    if (screen === "mfa-options-unavailable") return "unavailable" as const
    if (screen === "mfa-enroll") return "enroll" as const
    if (screen === "mfa-optional") return "optional" as const
    if (screen === "mfa-satisfied") return "satisfied" as const
    if (mfaChallengeLost()) return "expired" as const
    if (options.adapter.mfaChallengeFactors === undefined || enrollmentFactors.get() !== undefined)
      return "select" as const
    const read = challengeFactors.get().state
    if (read !== "ready") return read
    if (mfaFactors().length > 0) return "select" as const
    if (challengeFactors.get().factors.includes("passkey") && !options.adapter.passkeySupported())
      return "passkey-unsupported" as const
    return "none" as const
  }
  // The token lives in memory only (never in storage or the URL), so a reload loses it.
  const mfaChallengeLost = () =>
    options.mfaChallengeRequired?.() === true &&
    challengeToken.get().length === 0 &&
    mfaChallengeScreens.has(activeScreen.get())
  const mfaChallengeFactorsLoad = async () => {
    const read = options.adapter.mfaChallengeFactors
    if (read === undefined) return
    const token = challengeToken.get()
    challengeFactors.set({ factors: [], state: "loading" })
    errorMessage.set(undefined)
    const result = await read()
    if (token !== challengeToken.get()) return
    if (!result.success) {
      challengeFactors.set({ factors: [], state: result.code === "mfa.invalid" ? "expired" : "unavailable" })
      return
    }
    challengeFactors.set({ factors: result.data, state: "ready" })
    const availability = mfaFactorAvailability()
    const usable = result.data.filter((factor) => availability[factor] !== false)
    const only = usable.length === 1 ? usable[0] : undefined
    // Replace the history entry: going back to a one-item list would only send the user forward again.
    if (only !== undefined && activeScreen.get() === "mfa") go(mfaFactorScreenGet(only), true, true)
  }
  const mfaRestart = () => {
    challengeToken.set("")
    challengeFactors.set({ factors: [], state: "loading" })
    go("chooser")
  }
  const mfaSingleFactor = () => enrollmentFactors.get() === undefined && mfaFactors().length === 1
  // The roster and its order come from the resolved login policy the discovery response
  // carries: the server already intersects preferred order, allowed factors, and runtime
  // availability. Recovery codes stay appended as the per-user emergency fallback — the server
  // verifies them on the challenge even when no policy factor is selected for it.
  const mfaFactors = (): readonly MfaFactor[] => {
    const forced = enrollmentFactors.get()
    if (forced !== undefined) return forced
    if (options.adapter.mfaChallengeFactors !== undefined) {
      const availability = mfaFactorAvailability()
      return challengeFactors.get().factors.filter((factor) => availability[factor] !== false)
    }
    const policy = discovery.get()?.policy
    const order = policy?.preferredFactorOrder ?? (["totp", "email_otp", "passkey"] as const)
    const allowed = new Set<MfaFactor>(policy?.allowedFactors ?? order)
    const availability = mfaFactorAvailability()
    const roster = order.filter((factor) => allowed.has(factor) && availability[factor] !== false)
    if (!roster.includes("recovery_code") && availability.recovery_code !== false) roster.push("recovery_code")
    return roster
  }
  const mfaFactorAvailability = (): Partial<Record<MfaFactor, boolean>> => ({
    email_otp: options.adapter.mfaEmailOtpStart !== undefined,
    passkey: options.adapter.mfaPasskeyAuthenticate !== undefined && options.adapter.passkeySupported(),
    recovery_code: true,
    totp: true,
  })
  const passkeyAuthenticate = async () => {
    if (!options.adapter.passkeySupported()) {
      passkeyStatus.set("unsupported")
      fail(messageTranslate("login.passkey.unsupported"))
      return
    }
    passkeyStatus.set("pending")
    preferenceSaveNow()
    const outcome = await run(
      () =>
        options.adapter.passkeyAuthenticate({
          statusSet: passkeyStatus.set,
        }),
      passkeyFailureMessage,
    )
    if (outcome === undefined) {
      const currentStatus = passkeyStatus.get()
      if (currentStatus === "pending" || currentStatus === "ready") passkeyStatus.set("failure")
      return
    }
    if (outcome.challenge !== undefined) passkeyStatus.set("mfa-continuation")
    authenticationApply(outcome)
  }
  const providerStart = async (providerId: string): Promise<boolean> => {
    providerStatus.set("pending")
    const started = await run(() => options.adapter.providerStart(providerId))
    if (started === undefined) {
      // The chooser starts the redirect without leaving it, so a failure has no visible
      // surface yet. Fall back to the provider screen to show the error with its retry
      // action. go() clears the failure state, so capture it and restore it afterwards.
      const message = errorMessage.get()
      if (activeScreen.get() !== "provider") go("provider")
      errorMessage.set(message)
      providerStatus.set("failure")
      return false
    }
    providerStatus.set("ready")
    return true
  }
  const providerSelect = (providerId: string) => {
    if (discovery.get()?.providers.some((provider) => provider.id === providerId)) {
      selectedProviderId.set(providerId)
      providerStatus.set("ready")
    }
  }
  const recoverySubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    const normalizedEmail = loginIdentifierNormalize(email.get())
    email.set(normalizedEmail)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))
      return invalid(messageTranslate("login.error.emailRecoveryRequired"))
    const requested = await run(() => options.adapter.recoveryRequest(email.get().trim()))
    if (requested !== undefined) {
      email.set("")
      go("recovery-sent")
    }
  }
  const recoveryResetSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    const token = options.recoveryToken?.() ?? ""
    if (token.length === 0) {
      recoveryResetStep.set("invalid-link")
      newPassword.set("")
      confirmPassword.set("")
      return invalid(messageTranslate("login.recovery.invalidLinkError"))
    }
    if (newPassword.get().length === 0) return invalid(messageTranslate("login.error.newPasswordRequired"))
    const policyMessage = passwordPolicyMessage(newPassword.get())
    if (policyMessage !== undefined) return invalid(policyMessage)
    if (newPassword.get() !== confirmPassword.get()) return invalid(messageTranslate("login.error.passwordMismatch"))
    const completed = await run(
      () => options.adapter.recoveryComplete(token, newPassword.get()),
      (result) => {
        if (result.code === "passwords.invalid") {
          recoveryResetStep.set("invalid-link")
          return messageTranslate("login.recovery.invalidLinkError")
        }
        if (result.code === "passwords.policy-rejected") return messageTranslate("login.recovery.policyRejected")
        return undefined
      },
    )
    if (completed !== undefined) {
      options.clearToken?.()
      newPassword.set("")
      confirmPassword.set("")
      recoveryResetStep.set("complete")
      go("recovery-complete")
      return
    }
    if (recoveryResetStep.get() === "invalid-link") {
      newPassword.set("")
      confirmPassword.set("")
    }
  }
  const logout = async () => {
    const revoked = await run(() => options.adapter.logout())
    if (revoked !== undefined) go("logout-done")
  }
  const recentAccountSelect = async (account: LoginRecentAccount | undefined) => {
    identifier.set(account?.identifier ?? "")
    if (account !== undefined) {
      rememberIdentifier.set(true)
      preferenceSchedule()
    }
    if (account === undefined) {
      go("password")
      return
    }
    const resumed = await run(() => options.adapter.recentAccountResume(account.sessionId))
    if (resumed === undefined) {
      go("password")
      return
    }
    interactionContinue()
  }

  onSettled(() => {
    if (initialStatus !== undefined && initialDiscovery === undefined) return
    void untrack(load)
  })
  createEffect(
    () => options.screen() === "register" && discovery.get()?.policy.allowRegistration === false,
    (unavailable) => {
      if (unavailable && requestedScreen !== "chooser") untrack(() => go("chooser", false))
    },
  )
  createEffect(options.screen, (routeScreen) => {
    const routeWasRequested = requestedScreen !== undefined
    if (requestedScreen !== undefined) {
      if (routeScreen !== requestedScreen) return
      requestedScreen = undefined
    }
    if (routeScreen === synchronizedRouteScreen) return
    const previousRouteScreen = synchronizedRouteScreen
    // Back and forward leave a sign-in too.
    if (!routeWasRequested) untrack(() => signInForget(previousRouteScreen, routeScreen))
    synchronizedRouteScreen = routeScreen
    selectedScreen = routeScreen
    activeScreen.set(routeScreen)
    const enteredWhatsapp =
      (routeScreen === "whatsapp-otp" || routeScreen === "whatsapp-otp-code") &&
      previousRouteScreen !== "whatsapp-otp" &&
      previousRouteScreen !== "whatsapp-otp-code"
    if (!routeWasRequested && enteredWhatsapp) untrack(whatsappAvailabilityRefresh)
  })
  createEffect(
    () => {
      const routeScreen = options.screen()
      if (routeScreen !== "whatsapp-otp" && routeScreen !== "whatsapp-otp-code") return undefined
      const refreshVersion = whatsappAvailabilityRefreshVersion.get()
      const found = discovery.get()
      return {
        refreshVersion,
        unavailable:
          found !== undefined &&
          !(found.policy.allowWhatsappOtp === true && options.adapter.whatsappOtpAvailable?.() === true),
      }
    },
    (availability) => {
      // The route synchronization effect starts a fresh probe on history navigation.
      // A pending probe must win over the policy calculated before this commit.
      if (availability?.unavailable && !whatsappAvailabilityRefreshing && requestedScreen !== "chooser")
        untrack(() => go("chooser", false))
    },
  )
  createEffect(
    () => {
      const currentScreen = activeScreen.get()
      return [
        currentScreen,
        currentScreen === "recovery-reset" ? options.recoveryResetInitialStep?.() : undefined,
      ] as const
    },
    ([currentScreen, step]) => {
      if (currentScreen === "recovery-reset") recoveryResetStep.set(step ?? "ready")
      if (currentScreen === "recovery-complete") recoveryResetStep.set("complete")
    },
  )
  // Reads the choices whenever the factor list is shown: after any primary sign-in and after an external redirect.
  createEffect(
    () =>
      activeScreen.get() === "mfa" && status.get() === "ready" && discovery.get() !== undefined
        ? challengeToken.get()
        : "",
    (token) => {
      if (token.length > 0) untrack(() => void mfaChallengeFactorsLoad())
    },
  )
  createEffect(activeScreen.get, (screen) => {
    const focusRequest = ++screenFocusRequest
    if (
      screen !== "email-otp" &&
      screen !== "email-otp-code" &&
      screen !== "whatsapp-otp" &&
      screen !== "whatsapp-otp-code"
    )
      return
    queueMicrotask(() => {
      if (focusRequest !== screenFocusRequest || activeScreen.get() !== screen) return
      if (screen === "email-otp") emailOtpEmailInput?.focus()
      if (screen === "email-otp-code") emailOtpCodeInput?.focus()
      if (screen === "whatsapp-otp") whatsappOtpPhoneInput?.focus()
      if (screen === "whatsapp-otp-code") whatsappOtpCodeInput?.focus()
    })
  })
  createEffect(status.get, (currentStatus) => {
    const focusRequest = ++lifecycleHeadingFocusRequest
    if (currentStatus !== "loading" && currentStatus !== "continuing" && currentStatus !== "fatal") return
    queueMicrotask(() => {
      if (focusRequest !== lifecycleHeadingFocusRequest || status.get() !== currentStatus) return
      lifecycleHeading?.focus()
    })
  })
  onCleanup(resendTimerStop)
  onCleanup(mfaEmailOtpResendTimerStop)
  onCleanup(whatsappOtpResendTimerStop)
  onCleanup(whatsappOtpStartRetryTimerStop)
  onCleanup(whatsappOtpVerifyRetryTimerStop)

  return {
    challengeToken,
    code,
    confirmPassword,
    discovery: discovery.get,
    displayName,
    email,
    emailOtpResend,
    emailOtpResendAllowed,
    emailOtpResendCountdown: resendCountdown.get,
    emailOtpSubmit,
    emailOtpNotice: emailOtpNotice.get,
    errorMessage: errorMessage.get,
    go,
    identifier,
    identifierInputRegister: (element: HTMLInputElement) => {
      identifierInput = element
    },
    lifecycleHeadingRegister: (element: HTMLHeadingElement) => {
      lifecycleHeading = element
    },
    load: () => void load(true),
    logout,
    methods: () => {
      const found = discovery.get()
      return found === undefined
        ? []
        : loginPrimaryMethodsGet(
            found.policy,
            found.providers.length,
            options.adapter.whatsappOtpAvailable?.() ?? false,
          )
    },
    mfaSubmit,
    mfaCodeInputMode: () => (options.screen() === "mfa-recovery-code" ? "text" : "numeric"),
    mfaCodeSet: (value: string) => {
      const kind = options.screen() === "mfa-recovery-code" ? "recovery_code" : "totp"
      code.set(mfaCodeNormalize(kind, value))
    },
    mfaCodeValid: () => {
      const value = code.get()
      return options.screen() === "mfa-recovery-code" ? /^[A-Z0-9-]{8,64}$/.test(value) : /^\d{6}$/.test(value)
    },
    mfaEmailOtpAvailable: () => options.adapter.mfaEmailOtpStart !== undefined,
    mfaEmailOtpEnroll,
    mfaEmailOtpNotice: mfaEmailOtpNotice.get,
    mfaEmailOtpResend,
    mfaEmailOtpResendCountdown: mfaEmailOtpResendCountdown.get,
    mfaEmailOtpSend: () => mfaEmailOtpStart(options.screen() === "mfa-email-otp-enroll"),
    mfaEmailOtpStage: (): MfaEmailOtpStage =>
      options.screen() === "mfa-email-otp-enroll"
        ? "enroll"
        : options.screen() === "mfa-email-otp-code"
          ? "code"
          : "send",
    mfaBack: () => (mfaSingleFactor() ? mfaRestart() : go("mfa")),
    mfaChallengeLost,
    mfaEnrollmentForced: () => enrollmentFactors.get() !== undefined,
    mfaFactors,
    mfaFactorAvailability,
    mfaMode,
    mfaOptionsRetry: () =>
      options.adapter.mfaChallengeFactors === undefined ? go("mfa") : void mfaChallengeFactorsLoad(),
    mfaPasskeyAvailable: () => options.adapter.mfaPasskeyAuthenticate !== undefined,
    mfaPasskeyAuthenticate,
    mfaRestart,
    mfaSingleFactor,
    newPassword,
    passkeyAuthenticate,
    passkeyStatus: passkeyStatus.get,
    passkeySupported: options.adapter.passkeySupported,
    password,
    passwordInputRegister: (element: HTMLInputElement) => {
      passwordInput = element
    },
    passwordValid: () => identifier.get().trim().length > 0 && password.get().length > 0,
    passwordChangeSubmit,
    passwordChangeExpired: () => options.passwordChangeExpired?.() ?? false,
    passwordSubmit,
    pending: pending.get,
    phoneNumber,
    providerStart,
    provider: () => {
      const found = discovery.get()
      const selected = selectedProviderId.get()
      if (selected !== undefined) return found?.providers.find((provider) => provider.id === selected)
      return found?.providers[0]
    },
    providerStatus: providerStatus.get,
    providerSelect,
    recentAccounts: recentAccounts.get,
    recentAccountSelect,
    recoveryRequestStep: () =>
      options.recoveryRequestStep?.() ?? (discovery.get()?.policy.allowPasswordRecovery === false ? "fatal" : "email"),
    recoveryResetSubmit,
    recoveryResetStep: recoveryResetStep.get,
    recoverySubmit,
    registerSubmit,
    resendAt: resendAt.get,
    revealPassword,
    rememberIdentifier: rememberIdentifier.get,
    rememberIdentifierChange: (event: Event & { readonly currentTarget: HTMLInputElement }) => {
      rememberIdentifier.set(event.currentTarget.checked)
      preferenceSchedule()
    },
    screen: activeScreen.get,
    status: status.get,
    totpEnrollStart,
    totpEnrollSubmit,
    totpSecret: totpSecret.get,
    totpSetup: totpSetup.get,
    totpSetupUnavailable: mfaSetupUnavailable,
    userName,
    validationMessage: validationMessage.get,
    verifyEmailSubmit,
    emailOtpEmailInputRegister: (element: HTMLInputElement) => {
      emailOtpEmailInput = element
    },
    emailOtpCodeInputRegister: (element: HTMLInputElement) => {
      emailOtpCodeInput = element
    },
    emailOtpCodeSet: (value: string) => code.set(emailOtpCodeNormalize(value)),
    emailOtpChangeEmail: () => {
      code.set("")
      challengeId.set("")
      resendAtSet(0)
      emailOtpNotice.set(undefined)
      errorMessage.set(undefined)
      validationMessage.set(undefined)
      options.navigate(loginScreenPathGet("email-otp", options.basePath))
      queueMicrotask(() => emailOtpEmailInput?.focus())
    },
    whatsappOtpAvailable: () => {
      const found = discovery.get()
      return found?.policy.allowWhatsappOtp === true && options.adapter.whatsappOtpAvailable?.() === true
    },
    whatsappOtpCodeInputRegister: (element: HTMLInputElement) => {
      whatsappOtpCodeInput = element
    },
    whatsappOtpCodeSet: (value: string) => code.set(value.replace(/\D/g, "").slice(0, 6)),
    whatsappOtpCodeValid,
    whatsappOtpPhoneInputRegister: (element: HTMLInputElement) => {
      whatsappOtpPhoneInput = element
    },
    whatsappOtpPhoneNumberValid,
    whatsappOtpResend,
    whatsappOtpResendAllowed,
    whatsappOtpResendCountdown: whatsappOtpResendCountdown.get,
    whatsappOtpStartAllowed,
    whatsappOtpStartRetryCountdown: whatsappOtpStartRetryCountdown.get,
    whatsappOtpSubmit,
    whatsappOtpVerifyAllowed,
    whatsappOtpVerifyRetryCountdown: whatsappOtpVerifyRetryCountdown.get,
    whatsappOtpChangePhone: () => {
      code.set("")
      whatsappOtpChallengeId.set("")
      whatsappOtpResendAtSet(0)
      whatsappOtpStartRetryAtSet(0)
      whatsappOtpVerifyRetryAtSet(0)
      errorMessage.set(undefined)
      validationMessage.set(undefined)
      options.navigate(loginScreenPathGet("whatsapp-otp", options.basePath))
      queueMicrotask(() => whatsappOtpPhoneInput?.focus())
    },
  }
}

export type LoginPageState = ReturnType<typeof loginPageStateCreate>

const mfaChallengeScreens: ReadonlySet<LoginScreen> = new Set([
  "mfa",
  "mfa-email-otp",
  "mfa-email-otp-code",
  "mfa-email-otp-enroll",
  "mfa-enroll",
  "mfa-passkey",
  "mfa-passkey-enroll",
  "mfa-recovery-code",
  "mfa-totp",
  "mfa-totp-enroll",
])

/** Screens that continue a sign-in after its first step. */
const signInStepScreens: ReadonlySet<LoginScreen> = new Set([...mfaChallengeScreens, "password-change-required"])

function mfaFactorScreenGet(factor: MfaFactor): LoginScreen {
  if (factor === "totp") return "mfa-totp"
  if (factor === "email_otp") return "mfa-email-otp"
  if (factor === "passkey") return "mfa-passkey"
  return "mfa-recovery-code"
}

/**
 * Factors an enrollment challenge can set up before any session exists. The challenge may list more, but only
 * authenticator-app setup has a challenge-token transport, so nothing else is offered on the forced screen.
 */
function enrollmentFactorsSupported(factors: readonly MfaFactor[] | undefined): readonly MfaFactor[] {
  return (factors ?? ["totp"]).filter((factor) => factor === "totp")
}
