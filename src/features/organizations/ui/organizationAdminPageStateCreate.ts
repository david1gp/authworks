import { createEffect, untrack } from "solid-js"
import type { Result, ResultErr } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionErrorDetailGet } from "../../../ui/production/productionErrorDetailGet.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import { productionPageReloadStateCreate } from "../../../ui/production/productionPageReloadStateCreate.js"
import { productionStepUpRefusalIs } from "../../../ui/production/productionStepUpRefusalIs.js"
import type { ExternalIdentityProviderCreateRequest } from "../../externalIdentities/public/externalIdentityProviderCreateRequestSchema.js"
import type { ExternalIdentityProvider } from "../../externalIdentities/public/externalIdentityProviderSchema.js"
import type { ExternalIdentityProviderUpdateRequest } from "../../externalIdentities/public/externalIdentityProviderUpdateRequestSchema.js"
import { passwordPolicyDefaults } from "../../passwords/public/passwordPolicyDefaults.js"
import type { PasswordPolicy } from "../../passwords/public/passwordPolicySchema.js"
import type { PasswordPolicySetRequest } from "../../passwords/public/passwordPolicySetRequestSchema.js"
import { organizationBrandingDefaultCreate } from "../domain/organizationBrandingDefaultCreate.js"
import type { OrganizationBranding } from "../public/organizationBrandingSchema.js"
import type { OrganizationDomain } from "../public/organizationDomainSchema.js"
import type { OrganizationInvitation } from "../public/organizationInvitationSchema.js"
import type { OrganizationListQuery } from "../public/organizationListQuerySchema.js"
import type { OrganizationLoginPolicyOverride } from "../public/organizationLoginPolicyOverrideSchema.js"
import type { OrganizationLoginPolicy } from "../public/organizationLoginPolicySchema.js"
import type { OrganizationMembership } from "../public/organizationMembershipSchema.js"
import type { OrganizationMetadata } from "../public/organizationMetadataSchema.js"
import type { OrganizationRoleId } from "../public/organizationRoleIdSchema.js"
import type { OrganizationRole } from "../public/organizationRoleSchema.js"
import type { Organization } from "../public/organizationSchema.js"
import type { OrganizationStatus } from "../public/organizationStatusSchema.js"
import type { OrganizationAdminAdapter } from "./organizationAdminAdapter.js"
import { organizationAdminFailureStatusSelect } from "./organizationAdminFailureStatusSelect.js"
import type { OrganizationAdminScreen } from "./organizationAdminScreenSchema.js"
import type { OrganizationAdminStatus } from "./organizationAdminStatusSchema.js"

const emptyPolicy: OrganizationLoginPolicy = {
  allowDomainDiscovery: true,
  allowEmailOtp: true,
  allowExternalIdentity: true,
  allowExternalIdentityAutoLinking: true,
  allowPasskey: true,
  allowPassword: true,
  allowPasswordRecovery: true,
  allowRegistration: true,
  allowWhatsappOtp: true,
  providerIds: null,
  sessionLifetimeSeconds: 30 * 24 * 60 * 60,
  requiredMfa: false,
  allowedFactors: ["passkey", "totp", "email_otp"],
  preferredFactorOrder: ["passkey", "totp", "email_otp"],
  minimumStepUpAssurance: "authenticated",
  mfaInitSkipLifetimeSeconds: null,
  secondFactorCheckLifetimeSeconds: null,
  multiFactorCheckLifetimeSeconds: null,
  forceMfaLocalOnly: false,
}

/** Only a 401 carrying a session code ends the session; every other refusal stays with the action that failed. */
const sessionExpiredGet = (failure: { code?: string; statusCode?: number }): boolean =>
  failure.statusCode === 401 &&
  (failure.code === "sessions.unauthorized" || failure.code === "sessions.authentication-required")

/** Last-good content of one organization screen; a field is present only for the screens that display it. */
type OrganizationAdminMemorySnapshot = {
  readonly branding?: OrganizationBranding
  readonly domains?: OrganizationDomain[]
  readonly memberships?: OrganizationMembership[]
  readonly nextPageToken?: string
  readonly organization?: Organization
  readonly organizations?: Organization[]
  readonly overrides?: OrganizationLoginPolicyOverride
  readonly passwordPolicy?: PasswordPolicy
  readonly policy?: OrganizationLoginPolicy
  readonly providers?: ExternalIdentityProvider[]
  readonly realmPolicy?: OrganizationLoginPolicy
}

/**
 * Shared, adapter-agnostic behaviour for every organization administration page: loading,
 * pagination, mutation, one-time invitation tokens, and destructive confirmation handling.
 */
export function organizationAdminPageStateCreate(options: {
  readonly adapter: OrganizationAdminAdapter
  readonly confirm?: (message: string) => boolean | Promise<boolean>
  readonly initialInvitationToken?: () => string | undefined
  readonly listSearch?: () => string
  readonly listStatus?: () => OrganizationListQuery["status"]
  readonly onInvitationTokenDismiss?: () => void
  /** Called after a successful rename or slug change, so surfaces that list organizations can show the new values. */
  readonly onOrganizationUpdated?: (organization: Organization) => void
  readonly organizationId: () => string
  readonly reloadKey?: () => string
  readonly screen: () => OrganizationAdminScreen
}) {
  // Every destructive guard awaits the shared in-app prompt. Without a wired prompt the
  // guard declines, so an unwired screen can never destroy anything silently.
  const confirmed = async (message: string) => (await options.confirm?.(message)) === true
  const status = createSignalObject<OrganizationAdminStatus>("loading")
  const error = createSignalObject<string | undefined>(undefined)
  const notice = createSignalObject<string | undefined>(undefined)
  const pendingId = createSignalObject<string | undefined>(undefined)
  let domainClaimInFlight = false
  const domainClaimError = createSignalObject<string | undefined>(undefined)
  /** Inline notice for a refused action on the page (menu items, confirmations, inline forms). */
  const actionError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  /** Refused submit of an open dialog: shown inside the dialog, which stays open for a retry. */
  const dialogError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const organizations = createSignalObject<Organization[]>([])
  const organization = createSignalObject<Organization | undefined>(undefined)
  const memberships = createSignalObject<OrganizationMembership[]>([])
  const invitations = createSignalObject<OrganizationInvitation[]>([])
  const domains = createSignalObject<OrganizationDomain[]>([])
  // The claim response is the only place the DNS verification record is ever returned (the server stores just its
  // hash), and every later list omits it. Keep it for the page session so the reload after a claim, or a later
  // reload while the domain is still unverified, does not drop the record the administrator needs to publish.
  const claimedVerifications = new Map<string, NonNullable<OrganizationDomain["verification"]>>()
  const domainWithClaimedVerification = (domain: OrganizationDomain): OrganizationDomain => {
    if (domain.verified) {
      claimedVerifications.delete(domain.domain)
      return domain
    }
    const verification = domain.verification ?? claimedVerifications.get(domain.domain)
    return verification === undefined ? domain : { ...domain, verification }
  }
  const providers = createSignalObject<ExternalIdentityProvider[]>([])
  const roles = createSignalObject<OrganizationRole[]>([])
  const branding = createSignalObject<OrganizationBranding>(organizationBrandingDefaultCreate())
  const policy = createSignalObject<OrganizationLoginPolicy>(emptyPolicy)
  const realmPolicy = createSignalObject<OrganizationLoginPolicy>(emptyPolicy)
  const overrides = createSignalObject<OrganizationLoginPolicyOverride>({})
  const metadataItems = createSignalObject<OrganizationMetadata[]>([])
  const passwordPolicy = createSignalObject<PasswordPolicy>({ ...passwordPolicyDefaults })
  const nextPageToken = createSignalObject<string | undefined>(undefined)
  const pageTokens = createSignalObject<string[]>([])
  const invitationToken = createSignalObject<string | undefined>(untrack(() => options.initialInvitationToken?.()))

  const pageReload = productionPageReloadStateCreate()
  /** Load failures and session expiry only: this replaces the page state. */
  const fail = (failure: { code?: string; errorMessage: string; statusCode?: number }) => {
    error.set(failure.errorMessage)
    if (sessionExpiredGet(failure)) return status.set("expired")
    status.set(organizationAdminFailureStatusSelect(failure))
  }
  const configurationUnavailableNoticeSet = () => {
    if (notice.get() === undefined) notice.set("configuration-partial")
  }
  // Partial-failure helper for the configuration screen. Essential reads fail the page;
  // non-essential reads (realm default policy, provider list) degrade to empty data with a
  // section-level notice. The supplemental result runs outside the essential await chain so a
  // slow or failing optional read can never delay or break the page.
  const configurationSupplementalLoad = (configurationId: string, isCurrent: () => boolean) => {
    void Promise.all([
      options.adapter.loginPolicyGet(""),
      options.adapter.providerList(configurationId),
      options.adapter.metadataList(configurationId),
    ]).then(([realmPolicyResult, providerList, metadataList]) => {
      if (!isCurrent()) return
      if (!realmPolicyResult.success || !providerList.success || !metadataList.success) {
        providers.set(providerList.success ? [...providerList.data.items] : [])
        metadataItems.set(metadataList.success ? [...metadataList.data.items] : [])
        configurationUnavailableNoticeSet()
        return
      }
      realmPolicy.set(realmPolicyResult.data.policy)
      providers.set([...providerList.data.items])
      metadataItems.set([...metadataList.data.items])
    })
  }
  const collectionStatus = (length: number) => status.set(length === 0 ? "empty" : "ready")
  const pageToken = () => pageTokens.get().at(-1)

  // Last-good content of each screen. It holds only the records the screen displays; one-time values such as the
  // invitation token are never part of a snapshot.
  const memorySnapshotCreate = (screen: OrganizationAdminScreen): OrganizationAdminMemorySnapshot => {
    if (screen === "organizations")
      return { nextPageToken: nextPageToken.get(), organizations: [...organizations.get()] }
    if (screen === "organization-detail")
      return { memberships: [...memberships.get()], organization: organization.get() }
    if (screen === "configuration")
      return {
        branding: branding.get(),
        domains: [...domains.get()],
        nextPageToken: nextPageToken.get(),
        organization: organization.get(),
        overrides: overrides.get(),
        policy: policy.get(),
      }
    return {
      overrides: overrides.get(),
      passwordPolicy: passwordPolicy.get(),
      policy: policy.get(),
      providers: [...providers.get()],
      realmPolicy: realmPolicy.get(),
    }
  }

  const memoryApply = (snapshot: OrganizationAdminMemorySnapshot) => {
    if (snapshot.organizations !== undefined) organizations.set([...snapshot.organizations])
    if (snapshot.organization !== undefined) organization.set(snapshot.organization)
    if (snapshot.memberships !== undefined) memberships.set([...snapshot.memberships])
    if (snapshot.branding !== undefined) branding.set(snapshot.branding)
    if (snapshot.domains !== undefined) domains.set([...snapshot.domains])
    if (snapshot.overrides !== undefined) overrides.set(snapshot.overrides)
    if (snapshot.policy !== undefined) policy.set(snapshot.policy)
    if (snapshot.realmPolicy !== undefined) realmPolicy.set(snapshot.realmPolicy)
    if (snapshot.passwordPolicy !== undefined) passwordPolicy.set(snapshot.passwordPolicy)
    if (snapshot.providers !== undefined) providers.set([...snapshot.providers])
    if ("nextPageToken" in snapshot) nextPageToken.set(snapshot.nextPageToken)
  }

  const memoryQuery = (screen: OrganizationAdminScreen) =>
    screen === "organizations"
      ? JSON.stringify({
          pageToken: pageToken() ?? "",
          search: options.listSearch?.().trim() ?? "",
          status: options.listStatus?.() ?? "",
        })
      : ""

  // A refetch of the same screen and organization keeps the last-good content visible (dimmed); a different
  // organization or screen shows the full loading state. A revisit restores the last-good content from memory first.
  const load = async () => {
    const screen = options.screen()
    const identity = screen === "organizations" ? screen : `${screen}:${options.organizationId()}`
    const query = memoryQuery(screen)
    if (!pageReload.shows(identity)) {
      const snapshot = productionPageMemory.get<OrganizationAdminMemorySnapshot>(identity, query)
      if (snapshot !== undefined) {
        memoryApply(snapshot)
        pageReload.show(identity)
        status.set("ready")
      }
    }
    const attempt = pageReload.start(identity, status.get() === "ready" || pageReload.shows(identity))
    if (!attempt.keepContent) status.set("loading")
    error.set(undefined)
    notice.set(undefined)
    try {
      await loadContent(screen, attempt)
    } finally {
      attempt.finish(status.get() === "ready")
      const settled = status.get()
      if (attempt.isCurrent() && (settled === "ready" || settled === "empty"))
        productionPageMemory.set(identity, query, memorySnapshotCreate(screen))
    }
  }

  const loadContent = async (screen: OrganizationAdminScreen, attempt: { readonly isCurrent: () => boolean }) => {
    const organizationId = options.organizationId()

    if (screen === "organizations") {
      const search = options.listSearch?.().trim() ?? ""
      const token = pageToken()
      const result = await options.adapter.organizationList({
        ...(search.length === 0 ? {} : { search }),
        ...(options.listStatus?.() === undefined ? {} : { status: options.listStatus?.() }),
        ...(token === undefined ? {} : { pageToken: token }),
      })
      if (!attempt.isCurrent()) return
      if (!result.success) return fail(result)
      organizations.set([...result.data.items])
      nextPageToken.set(result.data.nextPageToken)
      return collectionStatus(result.data.items.length)
    }
    if (screen === "organization-detail") {
      const [detail, membershipList] = await Promise.all([
        options.adapter.organizationGet(organizationId),
        options.adapter.membershipList(organizationId),
      ])
      if (!attempt.isCurrent()) return
      if (!detail.success) return fail(detail)
      if (!membershipList.success) return fail(membershipList)
      organization.set(detail.data.organization)
      memberships.set([...membershipList.data.items])
      return status.set("ready")
    }
    if (screen === "configuration") {
      const configurationId = options.organizationId()
      if (configurationId.length === 0) {
        error.set(messageTranslate("admin.common.permission"))
        return status.set("error")
      }
      const [detail, brandingResult, policyResult, domainList] = await Promise.all([
        options.adapter.organizationGet(configurationId),
        options.adapter.brandingGet(configurationId),
        options.adapter.loginPolicyGet(configurationId),
        options.adapter.domainList(configurationId),
      ])
      if (!attempt.isCurrent()) return
      if (!detail.success) return fail(detail)
      if (!brandingResult.success) return fail(brandingResult)
      if (!policyResult.success) return fail(policyResult)
      if (!domainList.success) return fail(domainList)
      organization.set(detail.data.organization)
      branding.set(brandingResult.data.branding)
      policy.set(policyResult.data.policy)
      overrides.set(policyResult.data.overrides)
      domains.set(domainList.data.items.map(domainWithClaimedVerification))
      nextPageToken.set(domainList.data.nextPageToken)
      configurationSupplementalLoad(configurationId, attempt.isCurrent)
      return status.set("ready")
    }
    if (screen === "login-policy") {
      const realmScope = organizationId.length === 0
      const [policyResult, realmPolicyResult, providerList, passwordPolicyResult] = await Promise.all([
        options.adapter.loginPolicyGet(organizationId),
        realmScope ? options.adapter.loginPolicyGet(organizationId) : options.adapter.loginPolicyGet(""),
        options.adapter.providerList(realmScope ? undefined : organizationId),
        realmScope ? options.adapter.passwordPolicyGet() : Promise.resolve(undefined),
      ])
      if (!attempt.isCurrent()) return
      if (!policyResult.success) return fail(policyResult)
      if (!realmPolicyResult.success) return fail(realmPolicyResult)
      if (passwordPolicyResult !== undefined) {
        if (!passwordPolicyResult.success) return fail(passwordPolicyResult)
        passwordPolicy.set(passwordPolicyResult.data.policy)
      }
      if (!providerList.success) {
        policy.set(policyResult.data.policy)
        realmPolicy.set(realmPolicyResult.data.policy)
        overrides.set(policyResult.data.overrides)
        providers.set([])
        configurationUnavailableNoticeSet()
        return status.set("ready")
      }
      policy.set(policyResult.data.policy)
      realmPolicy.set(realmPolicyResult.data.policy)
      overrides.set(policyResult.data.overrides)
      providers.set([...providerList.data.items])
      return status.set("ready")
    }
    error.set(messageTranslate("admin.common.permission"))
    return status.set("error")
  }

  /** A refused action with no dialog open: an inline notice; a lost session or a step-up request uses the page state. */
  const refusalShow = (result: ResultErr) => {
    if (sessionExpiredGet(result) || productionStepUpRefusalIs(result)) return fail(result)
    actionError.set(productionErrorDetailGet(result))
  }

  const mutate = async <T>(id: string, operation: () => Promise<Result<T>>) => {
    pendingId.set(id)
    actionError.set(undefined)
    notice.set(undefined)
    const result = await operation()
    pendingId.set(undefined)
    if (!result.success) {
      refusalShow(result)
      return undefined
    }
    return result.data
  }

  /** `mutate` for the submit of an open dialog: the refusal is shown in the dialog and the dialog stays open. */
  const dialogMutate = async <T>(id: string, operation: () => Promise<Result<T>>) => {
    pendingId.set(id)
    dialogError.set(undefined)
    notice.set(undefined)
    const result = await operation()
    pendingId.set(undefined)
    if (!result.success) {
      if (sessionExpiredGet(result) || productionStepUpRefusalIs(result)) fail(result)
      else dialogError.set(productionErrorDetailGet(result))
      return undefined
    }
    return result.data
  }

  // A new search or status filter always restarts from the first page; otherwise the
  // cursor of the previous filter would page through the new result set.
  const listSignature = () => `${options.listSearch?.() ?? ""}:${options.listStatus?.() ?? ""}`
  const appliedListSignature = createSignalObject("")
  createEffect(
    () =>
      `${options.screen()}:${options.organizationId()}:${pageToken() ?? ""}:${options.reloadKey?.() ?? ""}:${listSignature()}`,
    () =>
      untrack(() => {
        if (options.screen() === "organizations" && appliedListSignature.get() !== listSignature()) {
          appliedListSignature.set(listSignature())
          if (pageTokens.get().length > 0) {
            pageTokens.set([])
            return
          }
        }
        invitationToken.set(options.initialInvitationToken?.())
        void untrack(load)
      }),
  )

  return {
    branding: branding.get,
    actionErrorGet: actionError.get,
    brandingSave: async (next: OrganizationBranding) => {
      const saved = await mutate("branding", () => options.adapter.brandingSet(options.organizationId(), next))
      if (saved === undefined) return false
      branding.set(saved.branding)
      notice.set("branding-saved")
      status.set("ready")
      return true
    },
    domainDiscover: (domain: string) => dialogMutate("domain:discover", () => options.adapter.domainDiscover(domain)),
    domainClaim: async (domain: string, isPrimary: boolean) => {
      if (domainClaimInFlight || pendingId.get() !== undefined) return false
      domainClaimInFlight = true
      pendingId.set("domain:claim")
      domainClaimError.set(undefined)
      const claimed = await options.adapter.domainClaim(options.organizationId(), { domain, isPrimary }).finally(() => {
        domainClaimInFlight = false
        pendingId.set(undefined)
      })
      // Claim errors belong to the open form, not the page boundary: replacing the
      // page with an error would unmount the dialog and discard the retry journey.
      if (!claimed.success) {
        domainClaimError.set(claimed.errorMessage)
        return false
      }
      if (claimed.data.domain.verification !== undefined)
        claimedVerifications.set(claimed.data.domain.domain, claimed.data.domain.verification)
      notice.set("domain-claimed")
      await load()
      return true
    },
    dialogErrorClear: () => dialogError.set(undefined),
    dialogErrorGet: dialogError.get,
    domainClaimError: domainClaimError.get,
    domainRemove: async (domain: string) => {
      if (!(await confirmed(messageTranslate("admin.organizations.domains.removeConfirm", { domain })))) return
      const removed = await mutate(`domain:${domain}`, () =>
        options.adapter.domainRemove(options.organizationId(), domain),
      )
      if (removed === undefined) return
      claimedVerifications.delete(domain)
      domains.set(domains.get().filter((item) => item.domain !== domain))
      notice.set("domain-removed")
      collectionStatus(domains.get().length)
    },
    domains: domains.get,
    domainVerify: async (domain: string) => {
      const verified = await mutate(`domain:${domain}`, () =>
        options.adapter.domainVerify(options.organizationId(), domain),
      )
      if (verified === undefined) return
      notice.set("domain-verified")
      await load()
    },
    error: error.get,
    invitationCreate: async (email: string, invitationRoles: readonly OrganizationRoleId[]) => {
      const created = await mutate("invitation:create", () =>
        options.adapter.invitationCreate(options.organizationId(), { email, roles: [...invitationRoles] }),
      )
      if (created === undefined) return
      invitationToken.set(created.token)
      await load()
      notice.set("invitation-created")
    },
    invitationRevoke: async (invitationId: string, email: string) => {
      if (!(await confirmed(messageTranslate("admin.organizations.invitations.revokeConfirm", { email })))) return
      const revoked = await mutate(`invitation:${invitationId}`, () =>
        options.adapter.invitationRevoke(options.organizationId(), invitationId),
      )
      if (revoked === undefined) return
      notice.set("invitation-revoked")
      await load()
    },
    invitations: invitations.get,
    invitationToken: invitationToken.get,
    invitationTokenDismiss: () => {
      options.onInvitationTokenDismiss?.()
      invitationToken.set(undefined)
    },
    memberships: memberships.get,
    metadata: metadataItems.get,
    metadataSet: async (key: string, value: string) => {
      const saved = await mutate(`metadata:${key}`, () =>
        options.adapter.metadataSet(options.organizationId(), key, { value }),
      )
      if (saved === undefined) return false
      const items = metadataItems.get()
      const index = items.findIndex((item) => item.key === key)
      metadataItems.set(
        index >= 0 ? items.map((item) => (item.key === key ? saved.metadata : item)) : [...items, saved.metadata],
      )
      notice.set("metadata-saved")
      return true
    },
    metadataRemove: async (key: string) => {
      if (!(await confirmed(messageTranslate("admin.organizations.metadata.removeConfirm", { key })))) return false
      const removed = await mutate(`metadata:${key}`, () =>
        options.adapter.metadataRemove(options.organizationId(), key),
      )
      if (removed === undefined) return false
      metadataItems.set(metadataItems.get().filter((item) => item.key !== key))
      notice.set("metadata-removed")
      return true
    },
    membershipAdd: async (userId: string, membershipRoles: readonly OrganizationRoleId[]) => {
      const created = await mutate("membership:create", () =>
        options.adapter.membershipCreate(options.organizationId(), { roles: [...membershipRoles], userId }),
      )
      if (created === undefined) return
      notice.set("membership-added")
      await load()
    },
    membershipRemove: async (membershipId: string, userId: string) => {
      if (!(await confirmed(messageTranslate("admin.organizations.memberships.removeConfirm", { userId })))) return
      const removed = await mutate(`membership:${membershipId}`, () =>
        options.adapter.membershipRemove(options.organizationId(), membershipId),
      )
      if (removed === undefined) return
      memberships.set(memberships.get().filter((item) => item.id !== membershipId))
      notice.set("membership-removed")
      collectionStatus(memberships.get().length)
    },
    membershipRolesSet: async (membershipId: string, membershipRoles: readonly OrganizationRoleId[]) => {
      const updated = await mutate(`membership:${membershipId}`, () =>
        options.adapter.membershipUpdate(options.organizationId(), membershipId, { roles: [...membershipRoles] }),
      )
      if (updated === undefined) return
      memberships.set(memberships.get().map((item) => (item.id === membershipId ? updated.membership : item)))
      notice.set("membership-updated")
    },
    nextPageAvailable: () => nextPageToken.get() !== undefined,
    organizationId: options.organizationId,
    nextPageOpen: () => {
      const token = nextPageToken.get()
      if (token === undefined) return
      pageTokens.set([...pageTokens.get(), token])
    },
    notice: notice.get,
    organization: organization.get,
    organizationCreate: async (name: string) => {
      const created = await dialogMutate("organization:create", () => options.adapter.organizationCreate({ name }))
      if (created === undefined) return undefined
      notice.set("organization-created")
      await load()
      return created.organization
    },
    organizationLifecycleSet: async (nextStatus: OrganizationStatus) => {
      const confirmKey =
        nextStatus === "removed"
          ? "admin.organizations.lifecycle.removeConfirm"
          : nextStatus === "inactive"
            ? "admin.organizations.lifecycle.deactivateConfirm"
            : "admin.organizations.lifecycle.activateConfirm"
      if (!(await confirmed(messageTranslate(confirmKey)))) return
      const updated = await mutate("organization:lifecycle", () =>
        options.adapter.organizationLifecycleSet(options.organizationId(), { status: nextStatus }),
      )
      if (updated === undefined) return
      organization.set({ ...updated.organization })
      notice.set("organization-lifecycle")
    },
    organizationRename: async (name: string) => {
      const updated = await mutate("organization:rename", () =>
        options.adapter.organizationUpdate(options.organizationId(), { name }),
      )
      if (updated === undefined) return
      organization.set({ ...updated.organization })
      options.onOrganizationUpdated?.(updated.organization)
      notice.set("organization-renamed")
    },
    organizationSlugSet: async (slug: string) => {
      const updated = await mutate("organization:slug", () =>
        options.adapter.organizationUpdate(options.organizationId(), { slug }),
      )
      if (updated === undefined) return undefined
      organization.set({ ...updated.organization })
      options.onOrganizationUpdated?.(updated.organization)
      // No success notice: the follow-up navigation to the new slug URL is the confirmation.
      return updated.organization
    },
    organizations: organizations.get,
    overrides: overrides.get,
    pageIndex: () => pageTokens.get().length,
    passwordPolicy: passwordPolicy.get,
    passwordPolicySave: async (input: PasswordPolicySetRequest) => {
      const saved = await mutate("password-policy", () => options.adapter.passwordPolicySet(input))
      if (saved === undefined) return false
      passwordPolicy.set(saved.policy)
      notice.set("password-policy-saved")
      return true
    },
    pendingId: pendingId.get,
    policy: policy.get,
    policyScope: () => (options.organizationId().length === 0 ? "realm" : "organization"),
    policySave: async (next: OrganizationLoginPolicyOverride) => {
      const saved = await mutate("policy", () => options.adapter.loginPolicySet(options.organizationId(), next))
      if (saved === undefined) return false
      policy.set(saved.policy)
      if (options.organizationId().length === 0) realmPolicy.set(saved.policy)
      overrides.set(saved.overrides)
      notice.set("policy-saved")
      return true
    },
    previousPageAvailable: () => pageTokens.get().length > 0,
    previousPageOpen: () => pageTokens.set(pageTokens.get().slice(0, -1)),
    providerCreate: async (input: Omit<ExternalIdentityProviderCreateRequest, "organizationId">) => {
      const organizationId = options.organizationId()
      const created = await mutate("provider:create", () =>
        options.adapter.providerCreate({
          ...input,
          ...(organizationId.length === 0 ? {} : { organizationId }),
        }),
      )
      if (created === undefined) return
      notice.set("provider-created")
      await load()
    },
    providerDisable: async (providerId: string, displayName: string) => {
      if (!(await confirmed(messageTranslate("admin.organizations.providers.disableConfirm", { displayName })))) return
      const disabled = await mutate(`provider:${providerId}`, () => options.adapter.providerDisable(providerId))
      if (disabled === undefined) return
      providers.set(providers.get().map((item) => (item.id === providerId ? disabled.provider : item)))
      notice.set("provider-disabled")
    },
    providers: providers.get,
    providerSecretRotate: async (providerId: string, clientSecret: string) => {
      const rotated = await mutate(`provider:${providerId}`, () =>
        options.adapter.providerUpdate(providerId, { clientSecret }),
      )
      if (rotated === undefined) return
      providers.set(providers.get().map((item) => (item.id === providerId ? rotated.provider : item)))
      notice.set("provider-secret-rotated")
    },
    providerUpdate: async (providerId: string, input: ExternalIdentityProviderUpdateRequest) => {
      const updated = await mutate(`provider:${providerId}`, () => options.adapter.providerUpdate(providerId, input))
      if (updated === undefined) return false
      providers.set(providers.get().map((item) => (item.id === providerId ? updated.provider : item)))
      notice.set("provider-updated")
      return true
    },
    /** Save of the provider edit dialog: a refusal stays in that dialog. */
    providerEdit: async (providerId: string, input: ExternalIdentityProviderUpdateRequest) => {
      const updated = await dialogMutate(`provider:${providerId}`, () =>
        options.adapter.providerUpdate(providerId, input),
      )
      if (updated === undefined) return false
      providers.set(providers.get().map((item) => (item.id === providerId ? updated.provider : item)))
      notice.set("provider-updated")
      return true
    },
    reload: () => void load(),
    realmPolicy: realmPolicy.get,
    reloading: pageReload.reloading,
    roles: roles.get,
    screen: options.screen,
    status: status.get,
  }
}
