import { createEffect, onCleanup, untrack } from "solid-js"
import * as v from "valibot"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { confirmStateCreate } from "../../../ui/confirm/confirmStateCreate.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionSessionContextGet } from "../../../ui/production/productionSessionContextGet.js"
import type { ExternalIdentityCallbackResponse } from "../../externalIdentities/public/externalIdentityCallbackResponseSchema.js"
import { externalIdentityCallbackResponseSchema } from "../../externalIdentities/public/externalIdentityCallbackResponseSchema.js"
import type { ExternalIdentityProvider } from "../../externalIdentities/public/externalIdentityProviderSchema.js"
import type { ExternalIdentity } from "../../externalIdentities/public/externalIdentitySchema.js"
import type { MfaChallengeCompleteRequest } from "../../mfa/public/mfaChallengeCompleteRequestSchema.js"
import type { MfaChallengeResponse } from "../../mfa/public/mfaChallengeResponseSchema.js"
import type { MfaTotpEnrollmentStartResponse } from "../../mfa/public/mfaTotpEnrollmentStartResponseSchema.js"
import type { OidcRefreshTokenMetadata } from "../../oidc/public/oidcRefreshTokenMetadataSchema.js"
import type { PasskeyCredential } from "../../passkeys/public/passkeyCredentialSchema.js"
import type { SessionMe } from "../../sessions/public/sessionMeSchema.js"
import type { UserAuthenticationMethods } from "../../users/public/userAuthenticationMethodsSchema.js"
import type { User } from "../../users/public/userSchema.js"
import type { AccountSecurityHistoryItem } from "../public/accountSecurityHistoryItemSchema.js"
import { accountSecurityApiCreate } from "./accountSecurityApiCreate.js"
import type { AccountSecurityScreen } from "./accountSecurityScreenSchema.js"
import { accountUserMeHandoffCreate } from "./accountUserMeHandoffCreate.js"
import { passkeyRegistrationRun } from "./passkeyRegistrationRun.js"

const emptyMethods: UserAuthenticationMethods = {
  emailOtp: { available: false },
  passkeys: { credentials: [] },
  password: { available: false },
  recoveryCodes: { available: false, generatedAt: null, remaining: 0 },
  totp: { enrolled: false, enrollments: [] },
}

export function accountSecurityProductionStateCreate(options: {
  readonly apiBaseUrl?: string
  readonly onIdentityLinked?: () => void
  readonly realmId: () => string
  readonly screen: () => AccountSecurityScreen
  readonly userMeGet?: ReturnType<typeof accountSecurityApiCreate>["userGet"]
}) {
  const apiBaseUrl = options.apiBaseUrl ?? window.location.origin
  const api = accountSecurityApiCreate({ baseUrl: apiBaseUrl })
  const userMeGet =
    options.userMeGet ??
    accountUserMeHandoffCreate((realmId: string) => api.userGet(realmId), productionSessionContextGet())
  const status = createSignalObject<"error" | "loading" | "ready">("loading")
  const error = createSignalObject<string | undefined>(undefined)
  const pendingId = createSignalObject<string | undefined>(undefined)
  const sessions = createSignalObject<SessionMe[]>([])
  const refreshTokens = createSignalObject<OidcRefreshTokenMetadata[]>([])
  const refreshTokensNextPageToken = createSignalObject<string | undefined>(undefined)
  const securityHistory = createSignalObject<AccountSecurityHistoryItem[]>([])
  const securityHistoryNextPageToken = createSignalObject<string | undefined>(undefined)
  const passkeys = createSignalObject<PasskeyCredential[]>([])
  const methods = createSignalObject<UserAuthenticationMethods>(emptyMethods)
  const user = createSignalObject<User | undefined>(undefined)
  const identities = createSignalObject<ExternalIdentity[]>([])
  const identityProviders = createSignalObject<ExternalIdentityProvider[]>([])
  const identityLinkConfirmation = createSignalObject<
    Extract<ExternalIdentityCallbackResponse, { readonly kind: "link_confirmation" }> | undefined
  >(undefined)
  const identityLinkProvider = createSignalObject<string | undefined>(undefined)
  const identityLinkMessageNonce = createSignalObject<string | undefined>(undefined)
  const identityLinkCallbackOrigin = createSignalObject<string | undefined>(undefined)
  const oneTimeCodes = createSignalObject<string[]>([])
  const totpDialogOpen = createSignalObject(false)
  const totpError = createSignalObject<string | undefined>(undefined)
  const totpSetup = createSignalObject<MfaTotpEnrollmentStartResponse | undefined>(undefined)
  const totpCode = createSignalObject("")
  const totpRemoveStepUpChallenge = createSignalObject<MfaChallengeResponse | undefined>(undefined)
  const totpRemoveStepUpCode = createSignalObject("")
  const totpRemoveStepUpError = createSignalObject<string | undefined>(undefined)
  const totpRemoveStepUpEnrollmentId = createSignalObject<string | undefined>(undefined)
  const identityStepUpChallenge = createSignalObject<MfaChallengeResponse | undefined>(undefined)
  const identityStepUpCode = createSignalObject("")
  const identityStepUpError = createSignalObject<string | undefined>(undefined)
  const identityRecentAuthRequired = createSignalObject(false)
  const confirmation = confirmStateCreate()
  let totpFlowGeneration = 0
  let totpRemoveStepUpGeneration = 0
  let identityStepUpGeneration = 0
  let identityLinkPopup: Window | null = null
  type IdentityStepUpPendingAction = {
    readonly kind: "unlink"
    readonly providerId: string
    readonly externalSubject: string
  }
  let identityStepUpPendingAction: IdentityStepUpPendingAction | undefined

  const failed = (message: string) => {
    error.set(message)
    status.set("error")
  }
  const load = async (loadOptions: { readonly silent?: boolean } = {}) => {
    // A silent refresh keeps the rendered tiles (and any open dialog, such as a password change's success notice).
    if (loadOptions.silent !== true) status.set("loading")
    error.set(undefined)
    const realmId = options.realmId()
    const screen = options.screen()
    if (screen === "overview") {
      const [methodsResult, userResult, passkeysResult, identitiesResult, providersResult] = await Promise.all([
        api.methodsGet(realmId),
        userMeGet(realmId),
        api.passkeyList(realmId),
        api.identitiesList(realmId),
        api.identityProvidersList(realmId),
      ])
      if (!methodsResult.success) return failed(methodsResult.errorMessage)
      if (!userResult.success) return failed(userResult.errorMessage)
      if (!passkeysResult.success) return failed(passkeysResult.errorMessage)
      if (!identitiesResult.success) return failed(identitiesResult.errorMessage)
      if (!providersResult.success) return failed(providersResult.errorMessage)
      if (methodsResult.status === "current") methods.set(methodsResult.data)
      if (userResult.status === "current") user.set(userResult.data.user)
      passkeys.set(passkeysResult.data.items.filter((credential) => credential.revokedAt === null))
      identities.set(identitiesResult.data.items)
      identityProviders.set(providersResult.data.items)
    }
    if (screen === "devices") {
      const [sessionsResult, tokensResult, historyResult] = await Promise.all([
        api.sessionsList(realmId),
        api.refreshTokensList(realmId, { pageSize: 10 }),
        api.securityHistoryList(realmId, { pageSize: 10 }),
      ])
      if (!sessionsResult.success) return failed(sessionsResult.errorMessage)
      if (!tokensResult.success) return failed(tokensResult.errorMessage)
      if (!historyResult.success) return failed(historyResult.errorMessage)
      sessions.set(sessionsResult.data.items.filter((session) => session.revokedAt === null))
      refreshTokens.set(tokensResult.data.items)
      refreshTokensNextPageToken.set(tokensResult.data.nextPageToken)
      securityHistory.set(historyResult.data.items)
      securityHistoryNextPageToken.set(historyResult.data.nextPageToken)
    }
    if (screen === "sessions") {
      const result = await api.sessionsList(realmId)
      if (!result.success) return failed(result.errorMessage)
      sessions.set(result.data.items.filter((session) => session.revokedAt === null))
    }
    if (screen === "refresh-tokens") {
      const result = await api.refreshTokensList(realmId, { pageSize: 10 })
      if (!result.success) return failed(result.errorMessage)
      refreshTokens.set(result.data.items)
      refreshTokensNextPageToken.set(result.data.nextPageToken)
    }
    if (screen === "security-history") {
      const result = await api.securityHistoryList(realmId, { pageSize: 10 })
      if (!result.success) return failed(result.errorMessage)
      securityHistory.set(result.data.items)
      securityHistoryNextPageToken.set(result.data.nextPageToken)
    }
    if (screen === "passkeys") {
      const result = await api.passkeyList(realmId)
      if (!result.success) return failed(result.errorMessage)
      passkeys.set(result.data.items.filter((credential) => credential.revokedAt === null))
    }
    if (screen === "factors" || screen === "recovery-codes") {
      const result = await api.methodsGet(realmId)
      if (!result.success) return failed(result.errorMessage)
      if (result.status === "current") methods.set(result.data)
    }
    if (screen === "identities") {
      const [identitiesResult, providersResult] = await Promise.all([
        api.identitiesList(realmId),
        api.identityProvidersList(realmId),
      ])
      if (!identitiesResult.success) return failed(identitiesResult.errorMessage)
      if (!providersResult.success) return failed(providersResult.errorMessage)
      identities.set(identitiesResult.data.items)
      identityProviders.set(providersResult.data.items)
    }
    status.set("ready")
  }
  const mutate = async (id: string, operation: () => Promise<{ success: boolean; errorMessage?: string }>) => {
    pendingId.set(id)
    error.set(undefined)
    const result = await operation()
    pendingId.set(undefined)
    if (!result.success) {
      error.set(result.errorMessage)
      return false
    }
    // A silent refresh keeps the opened tile area in place; a loading swap would collapse it after every action.
    await load({ silent: true })
    return true
  }
  let identityLinkPoll: ReturnType<typeof setInterval> | undefined
  const identityLinkPollStop = () => {
    if (identityLinkPoll !== undefined) {
      clearInterval(identityLinkPoll)
      identityLinkPoll = undefined
    }
  }
  const identityLinkPopupClear = () => {
    identityLinkPollStop()
    identityLinkPopup?.close()
    identityLinkPopup = null
    identityLinkMessageNonce.set(undefined)
    identityLinkCallbackOrigin.set(undefined)
  }
  // The provider window closes itself after posting its result. When it closes without a
  // result (user closed it, provider error page, blocked navigation), surface an error
  // instead of hanging on "connecting" forever.
  const identityLinkPollStart = (popup: Window, expiresAt: number) => {
    identityLinkPollStop()
    identityLinkPoll = setInterval(() => {
      if (identityLinkPopup === null || identityLinkPopup !== popup) {
        identityLinkPollStop()
        return
      }
      if (identityLinkConfirmation.get() !== undefined) {
        identityLinkPollStop()
        return
      }
      let closed = false
      try {
        closed = popup.closed
      } catch (_error) {
        closed = false
      }
      if (closed || Date.now() > expiresAt) {
        identityLinkPopupClear()
        identityLinkProvider.set(undefined)
        pendingId.set(undefined)
        error.set(messageTranslate("account.identities.linkIncomplete"))
      }
    }, 500)
  }
  const identityLinkMessageReceive = (event: MessageEvent<unknown>) => {
    const providerId = identityLinkProvider.get()
    const messageNonce = identityLinkMessageNonce.get()
    const callbackOrigin = identityLinkCallbackOrigin.get()
    if (
      providerId === undefined ||
      messageNonce === undefined ||
      callbackOrigin === undefined ||
      event.origin !== callbackOrigin ||
      event.source !== identityLinkPopup
    )
      return
    const parsed = v.safeParse(externalIdentityCallbackResponseSchema, event.data)
    if (!parsed.success) return
    if (parsed.output.kind === "link_failure") {
      if (parsed.output.providerId !== providerId || parsed.output.messageNonce !== messageNonce) return
      identityLinkPopupClear()
      identityLinkProvider.set(undefined)
      pendingId.set(undefined)
      error.set(parsed.output.errorMessage)
      return
    }
    if (parsed.output.kind !== "link_confirmation") return
    if (parsed.output.providerId !== providerId || parsed.output.messageNonce !== messageNonce) return
    identityLinkConfirmation.set(parsed.output)
    identityLinkPollStop()
    identityLinkPopup?.close()
    identityLinkPopup = null
    identityLinkMessageNonce.set(undefined)
    identityLinkCallbackOrigin.set(undefined)
    pendingId.set(undefined)
  }
  window.addEventListener("message", identityLinkMessageReceive)
  onCleanup(() => {
    window.removeEventListener("message", identityLinkMessageReceive)
    identityLinkPollStop()
  })

  const totpFlowReset = () => {
    totpFlowGeneration += 1
    totpDialogOpen.set(false)
    totpError.set(undefined)
    totpSetup.set(undefined)
    totpCode.set("")
  }
  const totpRemoveStepUpReset = () => {
    totpRemoveStepUpGeneration += 1
    totpRemoveStepUpChallenge.set(undefined)
    totpRemoveStepUpCode.set("")
    totpRemoveStepUpError.set(undefined)
    totpRemoveStepUpEnrollmentId.set(undefined)
  }
  const totpRemoveStepUpStart = async (enrollmentId?: string) => {
    const generation = ++totpRemoveStepUpGeneration
    totpRemoveStepUpChallenge.set(undefined)
    totpRemoveStepUpCode.set("")
    totpRemoveStepUpError.set(undefined)
    totpRemoveStepUpEnrollmentId.set(enrollmentId)
    pendingId.set("totp:remove:step-up:start")
    const result = await api.mfaStepUpStart(options.realmId())
    if (generation !== totpRemoveStepUpGeneration) return
    if (result.success) {
      totpRemoveStepUpChallenge.set(result.data)
      pendingId.set("totp:remove:step-up")
      return
    }
    pendingId.set(undefined)
    totpRemoveStepUpError.set(result.errorMessage)
  }
  const totpRemoveStepUpCancel = () => {
    if (pendingId.get()?.startsWith("totp:remove:step-up") === true) pendingId.set(undefined)
    totpRemoveStepUpReset()
  }
  const totpRemoveExecute = async (enrollmentId?: string, afterStepUp = false): Promise<boolean> => {
    if (!afterStepUp && pendingId.get() !== undefined) return false
    pendingId.set("totp:remove")
    error.set(undefined)
    const result = await api.totpRemove(options.realmId(), enrollmentId === undefined ? {} : { enrollmentId })
    if (result.success) {
      pendingId.set(undefined)
      totpRemoveStepUpReset()
      await load({ silent: true })
      return true
    }
    if (result.code === "mfa.unauthorized" || result.code === "sessions.assurance-required") {
      pendingId.set(undefined)
      await totpRemoveStepUpStart(enrollmentId)
      return false
    }
    pendingId.set(undefined)
    error.set(result.errorMessage)
    return false
  }
  const totpRemove = async (enrollmentId?: string): Promise<boolean> => {
    if (
      !(await confirmation.confirm({
        acceptLabel: messageTranslate("account.factors.removeTotp"),
        message: messageTranslate("account.factors.removeTotp"),
      }))
    )
      return false
    return totpRemoveExecute(enrollmentId)
  }
  const totpRemoveStepUpComplete = async (input: {
    readonly code: string
    readonly factor?: MfaChallengeCompleteRequest["factor"]
  }): Promise<boolean> => {
    const challenge = totpRemoveStepUpChallenge.get()
    const enrollmentId = totpRemoveStepUpEnrollmentId.get()
    if (challenge === undefined) return false
    if (input.code.length === 0) return false
    pendingId.set("totp:remove:step-up:complete")
    totpRemoveStepUpError.set(undefined)
    const result = await api.mfaStepUpComplete(options.realmId(), {
      code: input.code,
      ...(input.factor === undefined ? {} : { factor: input.factor }),
      token: challenge.token,
    })
    if (!result.success) {
      pendingId.set(undefined)
      totpRemoveStepUpError.set(result.errorMessage)
      return false
    }
    totpRemoveStepUpReset()
    return totpRemoveExecute(enrollmentId, true)
  }
  const identityStepUpReset = () => {
    identityStepUpGeneration += 1
    identityStepUpChallenge.set(undefined)
    identityStepUpCode.set("")
    identityStepUpError.set(undefined)
    identityStepUpPendingAction = undefined
  }
  const identityStepUpCancel = () => {
    if (pendingId.get()?.startsWith("identity:step-up") === true) pendingId.set(undefined)
    identityStepUpReset()
    identityRecentAuthRequired.set(false)
  }
  const identityStepUpStart = async (pendingAction: IdentityStepUpPendingAction) => {
    const generation = ++identityStepUpGeneration
    identityStepUpChallenge.set(undefined)
    identityStepUpCode.set("")
    identityStepUpError.set(undefined)
    identityStepUpPendingAction = pendingAction
    identityRecentAuthRequired.set(false)
    pendingId.set("identity:step-up:start")
    const result = await api.mfaStepUpStart(options.realmId())
    if (generation !== identityStepUpGeneration) return false
    if (result.success) {
      identityStepUpChallenge.set(result.data)
      pendingId.set("identity:step-up")
      return true
    }
    pendingId.set(undefined)
    // No MFA factor available (or step-up denied): fall back to full re-authentication.
    identityRecentAuthRequired.set(true)
    error.set(messageTranslate("account.identities.recentAuthRequired"))
    return false
  }
  const identityLinkStartInner = async (providerId: string): Promise<boolean> => {
    const popup = window.open("about:blank", "authworks-external-identity", "popup,width=520,height=720")
    if (popup === null) {
      error.set(messageTranslate("account.identities.popupBlocked"))
      return false
    }
    identityLinkPopup = popup
    identityLinkProvider.set(providerId)
    identityLinkMessageNonce.set(undefined)
    identityLinkCallbackOrigin.set(undefined)
    pendingId.set(`identity:link:${providerId}`)
    error.set(undefined)
    identityRecentAuthRequired.set(false)
    const started = await api.identityLinkStart(options.realmId(), providerId)
    if (!started.success) {
      popup.close()
      identityLinkPopup = null
      identityLinkProvider.set(undefined)
      identityLinkMessageNonce.set(undefined)
      identityLinkCallbackOrigin.set(undefined)
      pendingId.set(undefined)
      error.set(started.errorMessage)
      return false
    }
    if (started.data.messageNonce === undefined || started.data.callbackOrigin !== window.location.origin) {
      popup.close()
      identityLinkPopup = null
      identityLinkProvider.set(undefined)
      identityLinkMessageNonce.set(undefined)
      identityLinkCallbackOrigin.set(undefined)
      pendingId.set(undefined)
      error.set(messageTranslate("account.identities.popupBlocked"))
      return false
    }
    identityLinkMessageNonce.set(started.data.messageNonce)
    identityLinkCallbackOrigin.set(started.data.callbackOrigin)
    popup.location.href = started.data.authorizationUrl
    identityLinkPollStart(popup, started.data.expiresAt)
    return true
  }
  const identityLinkConfirmInner = async (): Promise<boolean> => {
    const confirmation = identityLinkConfirmation.get()
    const providerId = identityLinkProvider.get()
    if (confirmation === undefined || providerId === undefined) return false
    const completed = await mutate("identity:link:confirm", () =>
      api.identityLinkComplete(options.realmId(), providerId, {
        confirm: true,
        confirmationToken: confirmation.confirmationToken,
      }),
    )
    if (completed) {
      identityLinkConfirmation.set(undefined)
      identityLinkProvider.set(undefined)
      identityLinkMessageNonce.set(undefined)
      identityLinkCallbackOrigin.set(undefined)
      options.onIdentityLinked?.()
      return true
    }
    return false
  }
  const identityUnlinkInner = async (providerId: string, externalSubject: string): Promise<boolean> => {
    const result = await mutate(`identity:${providerId}`, () =>
      api.identityUnlink(options.realmId(), providerId, externalSubject),
    )
    if (result) return true
    const failure = error.get() ?? ""
    if (failure.toLowerCase().includes("recent authentication")) {
      await identityStepUpStart({ kind: "unlink", externalSubject, providerId })
      return false
    }
    return false
  }
  const identityStepUpRetry = async (): Promise<boolean> => {
    const pendingAction = identityStepUpPendingAction
    if (pendingAction === undefined) return false
    await identityUnlinkInner(pendingAction.providerId, pendingAction.externalSubject)
    return true
  }
  const identityStepUpComplete = async (input: {
    readonly code: string
    readonly factor?: MfaChallengeCompleteRequest["factor"]
  }): Promise<boolean> => {
    const challenge = identityStepUpChallenge.get()
    if (challenge === undefined || input.code.length === 0) return false
    pendingId.set("identity:step-up:complete")
    identityStepUpError.set(undefined)
    const result = await api.mfaStepUpComplete(options.realmId(), {
      code: input.code,
      ...(input.factor === undefined ? {} : { factor: input.factor }),
      token: challenge.token,
    })
    if (!result.success) {
      pendingId.set(undefined)
      identityStepUpError.set(result.errorMessage)
      return false
    }
    // Step-up refreshes the session authentication time server-side; retry the pending link action.
    identityStepUpChallenge.set(undefined)
    identityStepUpCode.set("")
    pendingId.set(undefined)
    await load({ silent: true })
    await identityStepUpRetry()
    if (identityStepUpChallenge.get() === undefined) identityStepUpReset()
    return true
  }
  const totpStart = async () => {
    const generation = ++totpFlowGeneration
    totpDialogOpen.set(true)
    totpError.set(undefined)
    totpSetup.set(undefined)
    totpCode.set("")
    pendingId.set("totp:start")
    const result = await api.totpStart(options.realmId())
    if (pendingId.get() === "totp:start") pendingId.set(undefined)
    if (generation !== totpFlowGeneration || !totpDialogOpen.get()) return
    if (!result.success) {
      totpError.set(result.errorMessage)
      return
    }
    totpSetup.set(result.data)
  }
  const totpDialogOpenSet = (open: boolean) => {
    if (!open) {
      totpFlowReset()
      return
    }
    void totpStart()
  }

  createEffect(
    () => `${options.realmId()}:${options.screen()}`,
    () =>
      untrack(() => {
        oneTimeCodes.set([])
        totpFlowReset()
        totpRemoveStepUpCancel()
        identityStepUpCancel()
        void load()
      }),
  )

  return {
    code: totpCode.get,
    codeInput: (event: InputEvent & { currentTarget: HTMLInputElement }) => totpCode.set(event.currentTarget.value),
    confirmation,
    error: error.get,
    identities: identities.get,
    identityLinkCancel: () => {
      identityLinkConfirmation.set(undefined)
      identityLinkProvider.set(undefined)
      identityLinkPollStop()
      identityLinkMessageNonce.set(undefined)
      identityLinkCallbackOrigin.set(undefined)
      identityLinkPopup?.close()
      identityLinkPopup = null
    },
    identityLinkConfirm: () => identityLinkConfirmInner(),
    identityLinkConfirmation: identityLinkConfirmation.get,
    identityLinkProvider: identityLinkProvider.get,
    identityLinkStart: async (providerId: string) => {
      if (pendingId.get() !== undefined) return
      await identityLinkStartInner(providerId)
    },
    identityProviderLinked: (providerId: string) =>
      identities.get().some((identity) => identity.providerId === providerId),
    identityProviders: identityProviders.get,
    identityRecentAuthRequired: identityRecentAuthRequired.get,
    identityStepUpCancel,
    identityStepUpChallenge: identityStepUpChallenge.get,
    identityStepUpCode: identityStepUpCode.get,
    identityStepUpCodeInput: (event: InputEvent & { currentTarget: HTMLInputElement }) =>
      identityStepUpCode.set(event.currentTarget.value),
    identityStepUpComplete,
    identityStepUpError: identityStepUpError.get,
    identityStepUpPending: () => {
      const pending = pendingId.get()
      return pending === "identity:step-up:start" || pending === "identity:step-up:complete"
    },
    identityStepUpStart,
    identityUnlink: async (providerId: string, externalSubject: string) => {
      if (
        !(await confirmation.confirm({
          acceptLabel: messageTranslate("account.identities.unlink"),
          message: messageTranslate("account.identities.unlinkConfirm"),
        }))
      )
        return
      await identityUnlinkInner(providerId, externalSubject)
    },
    methods: methods.get,
    oneTimeCodes: oneTimeCodes.get,
    oneTimeCodesDismiss: () => oneTimeCodes.set([]),
    passkeyAdd: async () => {
      pendingId.set("passkey:add")
      error.set(undefined)
      const start = await api.passkeyStart(options.realmId())
      if (!start.success) {
        pendingId.set(undefined)
        return error.set(start.errorMessage)
      }
      const registration = await passkeyRegistrationRun(start.data)
      if (!registration.success) {
        pendingId.set(undefined)
        return error.set(registration.errorMessage)
      }
      await mutate("passkey:add", () => api.passkeyComplete(options.realmId(), registration.data))
    },
    passkeyRevoke: async (credentialId: string) => {
      if (
        !(await confirmation.confirm({
          acceptLabel: messageTranslate("account.passkeys.remove"),
          message: messageTranslate("account.passkeys.remove"),
        }))
      )
        return
      void mutate(`passkey:${credentialId}`, () => api.passkeyRevoke(options.realmId(), credentialId))
    },
    passkeys: passkeys.get,
    pendingId: pendingId.get,
    recoveryCodesGenerate: async () => {
      pendingId.set("recovery:generate")
      error.set(undefined)
      const result = await api.recoveryCodesGenerate(options.realmId())
      pendingId.set(undefined)
      if (!result.success) return error.set(result.errorMessage)
      oneTimeCodes.set([...result.data.codes])
      await load({ silent: true })
    },
    reload: () => void load({ silent: status.get() === "ready" }),
    refreshTokenRevoke: async (familyId: string) => {
      if (
        !(await confirmation.confirm({
          acceptLabel: messageTranslate("account.refreshTokens.revoke"),
          message: messageTranslate("account.refreshTokens.revokeConfirm"),
        }))
      )
        return
      return mutate(`refresh-token:${familyId}`, () => api.refreshTokenRevoke(options.realmId(), familyId))
    },
    refreshTokens: refreshTokens.get,
    refreshTokensLoadMore: async () => {
      const pageToken = refreshTokensNextPageToken.get()
      if (pageToken === undefined || pendingId.get() !== undefined) return
      pendingId.set("refresh-tokens:next")
      const result = await api.refreshTokensList(options.realmId(), { pageSize: 10, pageToken })
      pendingId.set(undefined)
      if (!result.success) return failed(result.errorMessage)
      refreshTokens.set([...refreshTokens.get(), ...result.data.items])
      refreshTokensNextPageToken.set(result.data.nextPageToken)
    },
    refreshTokensNextPageToken: refreshTokensNextPageToken.get,
    refreshTokensRevokeAll: async () => {
      if (
        !(await confirmation.confirm({
          acceptLabel: messageTranslate("account.refreshTokens.revokeAll"),
          message: messageTranslate("account.refreshTokens.revokeAllConfirm"),
        }))
      )
        return
      void mutate("refresh-tokens:all", () => api.refreshTokensRevokeAll(options.realmId()))
    },
    securityHistory: securityHistory.get,
    securityHistoryLoadMore: async () => {
      const pageToken = securityHistoryNextPageToken.get()
      if (pageToken === undefined || pendingId.get() !== undefined) return
      pendingId.set("security-history:next")
      const result = await api.securityHistoryList(options.realmId(), { pageSize: 10, pageToken })
      pendingId.set(undefined)
      if (!result.success) return failed(result.errorMessage)
      securityHistory.set([...securityHistory.get(), ...result.data.items])
      securityHistoryNextPageToken.set(result.data.nextPageToken)
    },
    securityHistoryNextPageToken: securityHistoryNextPageToken.get,
    screen: options.screen,
    sessionRevoke: async (sessionId: string) => {
      if (
        !(await confirmation.confirm({
          acceptLabel: messageTranslate("account.sessions.revoke"),
          message: messageTranslate("account.sessions.revokeConfirm"),
        }))
      )
        return
      void mutate(`session:${sessionId}`, () => api.sessionRevoke(options.realmId(), sessionId))
    },
    sessions: sessions.get,
    status: status.get,
    totpConfirm: async () => {
      const setup = totpSetup.get()
      if (setup === undefined) return
      const generation = totpFlowGeneration
      pendingId.set("totp:confirm")
      totpError.set(undefined)
      const result = await api.totpConfirm(options.realmId(), {
        code: totpCode.get(),
        enrollmentId: setup.enrollment.id,
      })
      if (pendingId.get() === "totp:confirm") pendingId.set(undefined)
      if (!result.success) {
        if (generation === totpFlowGeneration && totpDialogOpen.get()) totpError.set(result.errorMessage)
        return
      }
      await load({ silent: true })
      if (generation === totpFlowGeneration) totpFlowReset()
    },
    totpDialogOpen: totpDialogOpen.get,
    totpDialogOpenSet,
    totpError: totpError.get,
    totpRemove: (enrollmentId?: string) => totpRemove(enrollmentId),
    totpRemoveStepUpCancel,
    totpRemoveStepUpChallenge: totpRemoveStepUpChallenge.get,
    totpRemoveStepUpCode: totpRemoveStepUpCode.get,
    totpRemoveStepUpCodeInput: (event: InputEvent & { currentTarget: HTMLInputElement }) =>
      totpRemoveStepUpCode.set(event.currentTarget.value),
    totpRemoveStepUpComplete,
    totpRemoveStepUpEnrollmentId: totpRemoveStepUpEnrollmentId.get,
    totpRemoveStepUpError: totpRemoveStepUpError.get,
    totpRemoveStepUpPending: () => {
      const pending = pendingId.get()
      return pending === "totp:remove:step-up:start" || pending === "totp:remove:step-up:complete"
    },
    totpRemoveStepUpStart,
    totpRename: (enrollmentId: string, label: string) =>
      mutate(`totp:rename:${enrollmentId}`, () => api.totpRename(options.realmId(), enrollmentId, { label })),
    totpSetup: totpSetup.get,
    totpSetupDismiss: totpFlowReset,
    totpStart,
    user: user.get,
  }
}
