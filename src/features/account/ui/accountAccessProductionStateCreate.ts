import { createEffect, untrack } from "solid-js"
import type { Result, ResultErr } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { confirmStateCreate } from "../../../ui/confirm/confirmStateCreate.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionBootstrapHandoff } from "../../../ui/production/productionBootstrapHandoff.js"
import { productionErrorDetailGet } from "../../../ui/production/productionErrorDetailGet.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { productionSessionContextGet } from "../../../ui/production/productionSessionContextGet.js"
import type { ProductionSessionContextValue } from "../../../ui/production/productionSessionContextValue.js"
import { productionSessionUserIdGet } from "../../../ui/production/productionSessionUserIdGet.js"
import type { OidcConsent } from "../../oidc/public/oidcConsentSchema.js"
import type { OrganizationInvitationMeInspectResponse } from "../../organizations/public/organizationInvitationMeInspectResponseSchema.js"
import type { OrganizationInvitation } from "../../organizations/public/organizationInvitationSchema.js"
import type { OrganizationMe } from "../../organizations/public/organizationMeSchema.js"
import { accountEffectiveAccessGroupGet } from "../model/accountEffectiveAccessGroupGet.js"
import { accountEffectiveAccessGroupsCreate } from "../model/accountEffectiveAccessGroupsCreate.js"
import { accountOrganizationMeGet } from "../model/accountOrganizationMeGet.js"
import { accountViewedOrganizationIdResolve } from "../model/accountViewedOrganizationIdResolve.js"
import type { AccountEffectiveAccessEntry } from "../public/accountEffectiveAccessEntrySchema.js"
import { accountAccessApiCreate } from "./accountAccessApiCreate.js"
import type { AccountAccessScreen } from "./accountAccessScreenSchema.js"
import type { AccountAccessStatus } from "./accountAccessStatusSchema.js"

type FailedResult = { readonly code?: string; readonly errorMessage: string; readonly statusCode?: number }

/** Only a 401 carrying a session code means the session is gone; any other refusal is not expiry. */
const sessionExpiredGet = (failure: FailedResult): boolean =>
  failure.statusCode === 401 &&
  (failure.code === "sessions.unauthorized" || failure.code === "sessions.authentication-required")

export function accountAccessProductionStateCreate(
  screen: () => AccountAccessScreen,
  options: {
    readonly session?: ProductionSessionContextValue
    readonly viewedOrganizationId?: () => string | undefined
    readonly viewedOrganizationSelect?: (organizationId: string) => void
  } = {},
) {
  const session = options.session ?? productionSessionContextGet()
  const api = accountAccessApiCreate({ baseUrl: window.location.origin })
  const status = createSignalObject<AccountAccessStatus>("loading")
  const error = createSignalObject<string | undefined>(undefined)
  const pendingId = createSignalObject<string | undefined>(undefined)
  const notice = createSignalObject<string | undefined>(undefined)
  /** Refused action (consent revoke, invitation answer, organization switch): shown on the screen, the screen stays. */
  const actionRefusal = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const noticeOrganizationId = createSignalObject<string | undefined>(undefined)
  const organizations = createSignalObject<OrganizationMe[]>([])
  const consents = createSignalObject<OidcConsent[]>([])
  const invitations = createSignalObject<OrganizationInvitation[]>([])
  const invitation = createSignalObject<OrganizationInvitationMeInspectResponse["invitation"] | undefined>(undefined)
  const effectiveAccess = createSignalObject<AccountEffectiveAccessEntry[]>([])
  const effectiveAccessNextPageToken = createSignalObject<string | undefined>(undefined)
  const confirmation = confirmStateCreate()
  const activeOrganizationId = () => {
    const organization = session.guard.organization
    return typeof organization === "object" ? organization.organizationId : undefined
  }
  const localViewedOrganizationId = createSignalObject<string | undefined>(untrack(activeOrganizationId))
  const viewedOrganizationId = options.viewedOrganizationId ?? localViewedOrganizationId.get
  let viewedOrganizationExplicit = false
  const realmId = () => {
    const realm = session.guard.realm
    return typeof realm === "object" ? realm.realmId : ""
  }
  const token = () => new URLSearchParams(window.location.search).get("token") ?? ""
  const effectiveAccessGroups = () => accountEffectiveAccessGroupsCreate(effectiveAccess.get())
  const viewedOrganization = () => accountOrganizationMeGet(organizations.get(), viewedOrganizationId())
  const viewedEffectiveAccessGroup = () =>
    accountEffectiveAccessGroupGet(effectiveAccessGroups(), viewedOrganizationId())
  const viewedOrganizationSynchronize = (
    available = organizations.get(),
    active = activeOrganizationId(),
    currentStatus = status.get(),
  ) => {
    const current = viewedOrganizationId()
    if (currentStatus === "loading" && viewedOrganizationExplicit) return
    if (viewedOrganizationExplicit && accountOrganizationMeGet(available, current) === undefined)
      viewedOrganizationExplicit = false
    const next = accountViewedOrganizationIdResolve({
      activeOrganizationId: active,
      organizations: available,
      viewedOrganizationExplicit,
      viewedOrganizationId: current,
    })
    if (next !== current) localViewedOrganizationId.set(next)
  }

  /** Load failures only: this replaces the screen state. */
  const fail = (result: FailedResult, invitationOperation = false) => {
    error.set(result.errorMessage)
    if (result.statusCode === 401) return status.set("expired")
    if (result.statusCode === 403) return status.set("permission-denied")
    if (invitationOperation && result.code === "organizations.expired") return status.set("expired")
    if (invitationOperation && result.code === "organizations.not-found") return status.set("replayed")
    status.set("error")
  }
  /**
   * A refused action shows inline. Only a lost session expires the screen; an invitation that is expired or already
   * answered keeps its own invitation outcome, since that is the state of the invitation itself.
   */
  const refusalShow = (result: ResultErr, invitationOperation: boolean) => {
    if (sessionExpiredGet(result)) return fail(result)
    if (invitationOperation && result.code === "organizations.expired") {
      error.set(result.errorMessage)
      return status.set("expired")
    }
    if (invitationOperation && result.code === "organizations.not-found") {
      error.set(result.errorMessage)
      return status.set("replayed")
    }
    actionRefusal.set(productionErrorDetailGet(result))
  }
  let loadGeneration = 0
  const load = async () => {
    const generation = ++loadGeneration
    const loadScreen = screen()
    const loadRealmId = realmId()
    const loadOrganizationId =
      loadScreen === "organizations" || loadScreen === "effective-access"
        ? typeof session.guard.organization === "object"
          ? session.guard.organization.organizationId
          : undefined
        : undefined
    const isCurrentLoad = () =>
      generation === loadGeneration &&
      loadScreen === screen() &&
      loadRealmId === realmId() &&
      (loadScreen !== "organizations" && loadScreen !== "effective-access"
        ? true
        : loadOrganizationId === activeOrganizationId())
    status.set("loading")
    error.set(undefined)
    if (loadScreen === "organizations") {
      organizations.set([])
      const handed = productionBootstrapHandoff.take("memberships", {
        realmId: loadRealmId,
        userId: productionSessionUserIdGet(session),
      })
      const result = handed === undefined ? await api.organizationList(loadRealmId) : resultCreate(handed)
      if (!isCurrentLoad()) return
      if (!result.success) return fail(result)
      organizations.set(result.data.items)
      return status.set(result.data.items.length === 0 ? "empty" : "ready")
    }
    if (loadScreen === "effective-access") {
      effectiveAccess.set([])
      effectiveAccessNextPageToken.set(undefined)
      const result = await api.effectiveAccessList(loadRealmId, { pageSize: 25 })
      if (!isCurrentLoad()) return
      if (!result.success) return fail(result)
      effectiveAccess.set(result.data.items)
      effectiveAccessNextPageToken.set(result.data.nextPageToken)
      return status.set(result.data.items.length === 0 ? "empty" : "ready")
    }
    if (loadScreen === "consents") {
      const result = await api.consentList(loadRealmId)
      if (!isCurrentLoad()) return
      if (!result.success) return fail(result)
      consents.set(result.data.items)
      return status.set(result.data.items.length === 0 ? "empty" : "ready")
    }
    if (loadScreen === "invitations") {
      const result = await api.invitationList(loadRealmId)
      if (!isCurrentLoad()) return
      if (!result.success) return fail(result)
      invitations.set(result.data.items)
      return status.set(result.data.items.length === 0 ? "empty" : "ready")
    }
    if (token().length === 0) {
      error.set("missing-token")
      return status.set("error")
    }
    const result = await api.invitationInspect(loadRealmId, token())
    if (!isCurrentLoad()) return
    if (!result.success) return fail(result, true)
    invitation.set(result.data.invitation)
    status.set("ready")
  }
  const mutate = async <T>(id: string, operation: () => Promise<Result<T>>, invitationOperation = false) => {
    pendingId.set(id)
    actionRefusal.set(undefined)
    const result = await operation()
    pendingId.set(undefined)
    if (!result.success) {
      refusalShow(result, invitationOperation)
      return false
    }
    return true
  }

  createEffect(
    () => {
      const organizationScoped = screen() === "organizations" || screen() === "effective-access"
      const organization = organizationScoped ? session.guard.organization : undefined
      const organizationId = typeof organization === "object" ? organization.organizationId : ""
      return `${realmId()}:${screen()}:${token()}:${organizationId}`
    },
    () => {
      void untrack(load)
    },
  )
  if (options.viewedOrganizationId === undefined) {
    createEffect(
      () => [organizations.get(), activeOrganizationId(), status.get()] as const,
      (source) => untrack(() => viewedOrganizationSynchronize(...source)),
    )
  }
  return {
    actionRefusal: actionRefusal.get,
    activeOrganizationId,
    consentRevoke: async (clientId: string) => {
      if (
        !(await confirmation.confirm({
          acceptLabel: messageTranslate("common.revoke"),
          message: messageTranslate("account.access.consentRevokeConfirm", { clientId }),
        }))
      )
        return
      const succeeded = await mutate(`consent:${clientId}`, () => api.consentRevoke(realmId(), clientId))
      if (!succeeded) return
      const remaining = consents.get().filter((item) => item.clientId !== clientId)
      consents.set(remaining)
      noticeOrganizationId.set(undefined)
      notice.set("revoked")
      status.set(remaining.length === 0 ? "empty" : "ready")
    },
    consents: consents.get,
    confirmation,
    effectiveAccess: effectiveAccess.get,
    effectiveAccessGroups,
    effectiveAccessLoadMore: async () => {
      const pageToken = effectiveAccessNextPageToken.get()
      if (pageToken === undefined) return
      const loadGenerationSnapshot = loadGeneration
      const loadOrganizationId = activeOrganizationId()
      pendingId.set("effective-access:next")
      const result = await api.effectiveAccessList(realmId(), { pageSize: 25, pageToken })
      pendingId.set(undefined)
      if (loadGenerationSnapshot !== loadGeneration || loadOrganizationId !== activeOrganizationId()) return
      if (!result.success) return fail(result)
      effectiveAccess.set([...effectiveAccess.get(), ...result.data.items])
      effectiveAccessNextPageToken.set(result.data.nextPageToken)
    },
    effectiveAccessNextPageToken: effectiveAccessNextPageToken.get,
    error: error.get,
    invitation: invitation.get,
    invitationAccept: async () => {
      const succeeded = await mutate("invitation:accept", () => api.invitationAccept(realmId(), token()), true)
      if (succeeded) status.set("accepted")
    },
    invitationDecline: async () => {
      if (
        !(await confirmation.confirm({
          acceptLabel: messageTranslate("common.decline"),
          message: messageTranslate("account.access.invitationDeclineConfirm"),
        }))
      )
        return
      const succeeded = await mutate("invitation:decline", () => api.invitationDecline(realmId(), token()), true)
      if (succeeded) status.set("declined")
    },
    invitations: invitations.get,
    notice: () => {
      const scopedOrganizationId = noticeOrganizationId.get()
      return scopedOrganizationId === undefined || scopedOrganizationId === activeOrganizationId()
        ? notice.get()
        : undefined
    },
    organizationSwitch: async (organizationId: string) => {
      if (pendingId.get() !== undefined || session.organizationSwitchPending()) return
      const succeeded = await mutate(`organization:${organizationId}`, () => session.organizationSelect(organizationId))
      if (!succeeded) return
      if (activeOrganizationId() !== organizationId) return
      noticeOrganizationId.set(organizationId)
      notice.set(organizations.get().find((item) => item.organization.id === organizationId)?.organization.name)
    },
    organizations: organizations.get,
    pendingId: () => pendingId.get() ?? (session.organizationSwitchPending() ? "organization:switch" : undefined),
    reload: () => {
      noticeOrganizationId.set(undefined)
      notice.set(undefined)
      void load()
    },
    status: status.get,
    viewedEffectiveAccessGroup,
    viewedOrganization,
    viewedOrganizationId,
    viewedOrganizationSelect: (organizationId: string) => {
      if (options.viewedOrganizationSelect !== undefined) return options.viewedOrganizationSelect(organizationId)
      if (options.viewedOrganizationId !== undefined) return
      if (accountOrganizationMeGet(organizations.get(), organizationId) === undefined) {
        viewedOrganizationExplicit = false
        viewedOrganizationSynchronize()
        return
      }
      viewedOrganizationExplicit = true
      localViewedOrganizationId.set(organizationId)
    },
  }
}
