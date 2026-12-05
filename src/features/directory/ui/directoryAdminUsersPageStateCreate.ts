import { createEffect, untrack } from "solid-js"
import * as v from "valibot"
import type { Result } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionPageReloadStateCreate } from "../../../ui/production/productionPageReloadStateCreate.js"
import type { MachineUserCreateRequest } from "../../machineUsers/public/machineUserCreateRequestSchema.js"
import type { MachineUser } from "../../machineUsers/public/machineUserSchema.js"
import { machineAdminScopeListParse } from "../../machineUsers/ui/machineAdminScopeListParse.js"
import type { OrganizationInvitation } from "../../organizations/public/organizationInvitationSchema.js"
import type { OrganizationRoleId } from "../../organizations/public/organizationRoleIdSchema.js"
import type { UserCreateRequest } from "../../users/public/userCreateRequestSchema.js"
import type { User } from "../../users/public/userSchema.js"
import type { DirectoryEntry } from "../public/directoryEntrySchema.js"
import { directoryEntrySchema } from "../public/directoryEntrySchema.js"
import type { DirectoryOrganizationUserSummary } from "../public/directoryOrganizationUserSummarySchema.js"
import type { DirectoryUserListQuery } from "../public/directoryUserListSchema.js"
import type { DirectoryAdminAdapter, DirectoryAdminServiceAccountIssue } from "./directoryAdminAdapter.js"
import type { DirectoryAdminScope } from "./directoryAdminScopeSchema.js"
import type { DirectoryAdminTab } from "./directoryAdminTabSchema.js"
import { directoryAdminUsersQueryParse } from "./directoryAdminUsersQuerySchema.js"
import { directoryInvitationLinkCreate } from "./directoryInvitationLinkCreate.js"

type FailedResult = { readonly code?: string; readonly errorMessage: string; readonly statusCode?: number }

export type DirectoryAdminUsersStatus =
  | "loading"
  | "ready"
  | "empty"
  | "error"
  | "permission-denied"
  | "assurance-required"

/** Maps a coded API failure onto the status the users page presents. */
export function directoryAdminUsersFailureStatusSelect(failure: FailedResult): DirectoryAdminUsersStatus {
  if (failure.code === "sessions.assurance-required" || failure.code === "organizations.assurance-required")
    return "assurance-required"
  if (failure.code === "organizations.forbidden" || failure.statusCode === 401 || failure.statusCode === 403)
    return "permission-denied"
  return "error"
}

export type { DirectoryAdminScope } from "./directoryAdminScopeSchema.js"

export type DirectoryAdminUsersPageStateCreateOptions = {
  readonly adapter: DirectoryAdminAdapter
  /** Renders in-app destructive confirmations; without one the revoke guard declines. */
  readonly confirm: (message: string) => boolean | Promise<boolean>
  /** Forces the active tab (leader-scoped actors are restricted to the Teams tab). */
  readonly tabForce?: () => DirectoryAdminTab | undefined
  /** Reactive tenant context; the list reloads when the active realm, organization, or access changes. */
  readonly realmId: () => string
  readonly organizationId: () => string
  readonly realmAdministrator: () => boolean
  /** Reactive key forcing a reload, such as the selected demo fixture state. */
  readonly reloadKey?: () => string
  readonly search: () => string
  readonly invitationOrigin: string
  readonly invitationDemo?: boolean
  /** Kept in memory only: the one-time invitation token is shown once after creation. */
  readonly invitationTokenSeed?: () => string | undefined
  readonly onInvitationTokenAcknowledge?: () => void
}

const pageSize = 20

const cacheSchemaName = "authworks.admin.users"
const cacheEntrySchemaVersion = 2

const cacheRead = (key: string): DirectoryEntry[] | undefined => {
  try {
    if (typeof localStorage === "undefined") return undefined
    const raw = localStorage.getItem(key)
    if (raw === null) return undefined
    const parsed: unknown = JSON.parse(raw)
    const validated = v.safeParse(
      v.strictObject({
        entries: v.array(directoryEntrySchema),
        version: v.literal(cacheEntrySchemaVersion),
      }),
      parsed,
    )
    if (!validated.success) return undefined
    return [...validated.output.entries]
  } catch {
    return undefined
  }
}

const cacheWrite = (key: string, entries: readonly DirectoryEntry[]): void => {
  try {
    if (typeof localStorage === "undefined") return
    localStorage.setItem(key, JSON.stringify({ entries: [...entries], version: cacheEntrySchemaVersion }))
  } catch {
    // A blocked storage partition must not break the screen; the list simply reloads.
  }
}

/**
 * Shared, adapter-agnostic state for the users page: people search/sort/filter, service
 * accounts, pending invitations, and the invite/create dialogs. Views read only from here,
 * so production and demo render identically.
 */
export function directoryAdminUsersPageStateCreate(options: DirectoryAdminUsersPageStateCreateOptions) {
  const adapter = options.adapter
  const error = createSignalObject<string | undefined>(undefined)
  const notice = createSignalObject<string | undefined>(undefined)
  const validationMessage = createSignalObject<string | undefined>(undefined)
  const pendingId = createSignalObject<string | undefined>(undefined)
  const summary = createSignalObject<DirectoryOrganizationUserSummary | undefined>(undefined)
  const serviceAccounts = createSignalObject<readonly MachineUser[]>([])
  const invitations = createSignalObject<readonly OrganizationInvitation[]>([])
  const invitationToken = createSignalObject<string | undefined>(untrack(() => options.invitationTokenSeed?.()))
  const serviceSecret = createSignalObject<DirectoryAdminServiceAccountIssue | undefined>(undefined)
  const createdUser = createSignalObject<User | undefined>(undefined)
  const nextPageToken = createSignalObject<string | undefined>(undefined)
  const serviceNextPageToken = createSignalObject<string | undefined>(undefined)
  const invitationNextPageToken = createSignalObject<string | undefined>(undefined)
  const pageTokens = createSignalObject<readonly string[]>([])
  const servicePageTokens = createSignalObject<readonly string[]>([])
  const invitationPageTokens = createSignalObject<readonly string[]>([])

  const query = () => directoryAdminUsersQueryParse(options.search())
  const tab = (): DirectoryAdminTab => options.tabForce?.() ?? query().tab ?? "people"
  const scope = (): DirectoryAdminScope => {
    if (!options.realmAdministrator()) return "organization"
    return query().scope ?? "organization"
  }
  const cacheKey = () => `${cacheSchemaName}.${options.realmId()}.${options.organizationId()}.${scope()}`
  const cached = untrack(() => cacheRead(cacheKey()))
  const people = createSignalObject<readonly DirectoryEntry[]>(cached ?? [])
  const status = createSignalObject<DirectoryAdminUsersStatus>(cached?.length ? "ready" : "loading")
  // Content is identified by the directory dataset and tab: paging, searching, and filtering the same tab keep the
  // last-good rows visible, while switching tab, scope, or organization shows the full loading state.
  const contentIdentity = () => `${cacheKey()}:${tab()}`
  const pageReload = productionPageReloadStateCreate()
  if (cached?.length) pageReload.show(untrack(contentIdentity))

  const fail = (result: FailedResult) => {
    error.set(result.errorMessage)
    status.set(directoryAdminUsersFailureStatusSelect(result))
  }
  const confirmed = async (message: string) => (await options.confirm(message)) === true

  const peopleQuery = (): DirectoryUserListQuery => {
    const parsed = query()
    return {
      pageSize,
      ...(pageTokens.get().at(-1) === undefined ? {} : { pageToken: pageTokens.get().at(-1) as string }),
      ...(parsed.q !== undefined && parsed.q.length > 0 ? { search: parsed.q } : {}),
      ...(parsed.role !== undefined ? { role: parsed.role } : {}),
      ...(parsed.team !== undefined ? { team: parsed.team } : {}),
      ...(parsed.showDeleted === "true" ? { includeDeleted: true as const } : {}),
      sortBy: parsed.sort ?? "lastSignInAt",
      sortDirection: parsed.dir ?? (parsed.sort === "userName" ? "asc" : "desc"),
    }
  }

  const load = async () => {
    const attempt = pageReload.start(contentIdentity(), status.get() === "ready")
    if (!attempt.keepContent) status.set("loading")
    error.set(undefined)
    notice.set(undefined)
    try {
      await loadContent()
    } finally {
      attempt.finish(status.get() === "ready")
    }
  }

  const loadContent = async () => {
    const requestId = requestNext()
    const requestRealmId = options.realmId()
    const requestOrganizationId = options.organizationId()
    if (requestRealmId.length === 0 || requestOrganizationId.length === 0) {
      error.set(messageTranslate("admin.common.permission"))
      return status.set("permission-denied")
    }
    const activeTab = tab()
    if (activeTab === "service-accounts") {
      const pageToken = servicePageTokens.get().at(-1)
      const listed = await adapter.serviceAccountList(pageToken === undefined ? undefined : { pageSize, pageToken })
      if (!requestCurrent(requestId, requestRealmId, requestOrganizationId)) return
      if (!listed.success) return fail(listed)
      serviceAccounts.set([...listed.data.items])
      serviceNextPageToken.set(listed.data.nextPageToken)
      return status.set(listed.data.items.length === 0 ? "empty" : "ready")
    }
    if (activeTab === "invitations") {
      const pageToken = invitationPageTokens.get().at(-1)
      const listed = await adapter.invitationList(pageToken === undefined ? undefined : { pageSize, pageToken })
      if (!requestCurrent(requestId, requestRealmId, requestOrganizationId)) return
      if (!listed.success) return fail(listed)
      invitations.set([...listed.data.items])
      invitationNextPageToken.set(listed.data.nextPageToken)
      return status.set(listed.data.items.length === 0 ? "empty" : "ready")
    }
    const applyPeople = (
      data: { readonly items: readonly DirectoryEntry[]; readonly nextPageToken?: string },
      nextSummary: DirectoryOrganizationUserSummary | undefined,
    ) => {
      people.set([...data.items])
      summary.set(nextSummary)
      nextPageToken.set(data.nextPageToken)
      return status.set(data.items.length === 0 ? "empty" : "ready")
    }
    // The tenant context or a newer request may have superseded this one while the
    // adapter was in flight; a stale response must never repaint another org's tabs.
    if (scope() === "all") {
      // The realm list has no companion data, so realm scope reads the organization summary separately.
      const [listed, summaryResult] = await Promise.all([
        adapter.realmUserList(peopleQuery()),
        adapter.organizationUserSummary(),
      ])
      if (!requestCurrent(requestId, requestRealmId, requestOrganizationId)) return
      if (!listed.success) return fail(listed)
      if (!summaryResult.success) return fail(summaryResult)
      return applyPeople(listed.data, summaryResult.data)
    }
    // The organization list carries its summary in the same response (`include=summary`).
    const listed = await adapter.organizationUserList({ ...peopleQuery(), include: "summary" })
    if (!requestCurrent(requestId, requestRealmId, requestOrganizationId)) return
    if (!listed.success) return fail(listed)
    return applyPeople(listed.data, listed.data.summary)
  }

  const mutate = async <T>(id: string, operation: () => Promise<Result<T>>): Promise<T | undefined> => {
    const requestRealmId = options.realmId()
    const requestOrganizationId = options.organizationId()
    pendingId.set(id)
    error.set(undefined)
    const result = await operation()
    pendingId.set(undefined)
    // The tenant context may have changed while the mutation was in flight; a stale
    // completion must not repaint another organization's rows, secrets, or errors.
    if (requestRealmId !== options.realmId() || requestOrganizationId !== options.organizationId()) return undefined
    if (!result.success) {
      fail(result)
      return undefined
    }
    return result.data
  }

  const peopleFilterKey = () =>
    `${scope()}:${query().q ?? ""}:${query().role ?? ""}:${query().team ?? ""}:${query().sort ?? ""}:${query().dir ?? ""}:${query().showDeleted ?? ""}`
  let lastPeopleFilterKey: string | undefined
  let lastEffectKey: string | undefined
  const contextKey = () => `${options.realmId()}:${options.organizationId()}:${options.realmAdministrator()}`
  let lastContextKey = untrack(contextKey)
  let requestSequence = 0
  const requestNext = () => {
    requestSequence += 1
    return requestSequence
  }
  const requestCurrent = (requestId: number, realmId: string, organizationId: string): boolean =>
    requestId === requestSequence && realmId === options.realmId() && organizationId === options.organizationId()

  const contextReset = () => {
    // Cursors belong to the organization that produced them; rows and one-time dialog
    // context belong to the organization that was active when they were created.
    pageTokens.set([])
    servicePageTokens.set([])
    invitationPageTokens.set([])
    nextPageToken.set(undefined)
    serviceNextPageToken.set(undefined)
    invitationNextPageToken.set(undefined)
    people.set([])
    serviceAccounts.set([])
    invitations.set([])
    summary.set(undefined)
    createdUser.set(undefined)
    serviceSecret.set(undefined)
    invitationToken.set(undefined)
    validationMessage.set(undefined)
    notice.set(undefined)
  }

  const effectKeyGet = () =>
    `${tab()}:${scope()}:${query().q ?? ""}:${query().role ?? ""}:${query().team ?? ""}:${query().sort ?? ""}:${query().dir ?? ""}:${query().showDeleted ?? ""}:${pageTokens.get().length}:${servicePageTokens.get().length}:${invitationPageTokens.get().length}:${options.realmId()}:${options.organizationId()}:${options.realmAdministrator()}:${options.reloadKey?.() ?? ""}`

  createEffect(effectKeyGet, (effectKey) =>
    untrack(() => {
      // Dialog visibility lives in `?dialog=`, which the key above deliberately excludes.
      // `on` reruns for every `location.search` change, so without this guard opening or
      // closing a dialog refetches the list and flashes the loading state behind it.
      if (effectKey === lastEffectKey) return
      lastEffectKey = effectKey
      // A new tenant context invalidates every cursor, row, and one-time dialog secret:
      // drop them before loading so the previous organization's data is never shown.
      const nextContextKey = contextKey()
      if (nextContextKey !== lastContextKey) {
        lastContextKey = nextContextKey
        lastPeopleFilterKey = peopleFilterKey()
        contextReset()
        // Resetting cursors changes the key above and would echo a second load; the
        // recomputed key keeps that echo from refetching.
        lastEffectKey = effectKeyGet()
        void load()
        return
      }
      // A page cursor belongs to the filter that produced it: drop it before loading a new
      // filter, otherwise the new list starts mid-page and can come back empty.
      const filterKey = peopleFilterKey()
      if (lastPeopleFilterKey !== filterKey) {
        lastPeopleFilterKey = filterKey
        if (pageTokens.get().length > 0) {
          pageTokens.set([])
          return
        }
      }
      void load()
    }),
  )

  return {
    createdUser: createdUser.get,
    error: error.get,
    invitationCreateSubmit: async (input: { email: string; roles: readonly OrganizationRoleId[]; teamId?: string }) => {
      validationMessage.set(undefined)
      const email = input.email.trim()
      if (email.length < 3 || !email.includes("@")) {
        validationMessage.set(messageTranslate("admin.users.inviteEmailInvalid"))
        return
      }
      if (input.roles.length === 0) {
        validationMessage.set(messageTranslate("admin.users.inviteRolesInvalid"))
        return
      }
      const created = await mutate("invitation:create", () =>
        adapter.invitationCreate({
          email,
          roles: [...input.roles],
          ...(input.teamId === undefined ? {} : { teamId: input.teamId }),
        }),
      )
      if (created === undefined) {
        // The page-level error is invisible inside the dialog; mirror it into the dialog channel.
        validationMessage.set(error.get() ?? messageTranslate("common.error"))
        return
      }
      invitationToken.set(created.token)
      notice.set(messageTranslate("admin.users.inviteSent"))
      await load()
    },
    invitationRevoke: async (invitationId: string, email: string) => {
      const realmId = options.realmId()
      const organizationId = options.organizationId()
      if (!(await confirmed(messageTranslate("admin.users.inviteRevokeConfirm", { email })))) return
      if (realmId !== options.realmId() || organizationId !== options.organizationId()) return
      const revoked = await mutate(`invitation:${invitationId}`, () => adapter.invitationRevoke(invitationId))
      if (revoked === undefined) return
      notice.set(messageTranslate("admin.users.inviteRevoked"))
      await load()
    },
    invitations: invitations.get,
    invitationLink: () => {
      const token = invitationToken.get()
      return token === undefined
        ? undefined
        : directoryInvitationLinkCreate(options.invitationOrigin, token, options.invitationDemo === true)
    },
    invitationToken: invitationToken.get,
    invitationTokenAcknowledge: () => {
      options.onInvitationTokenAcknowledge?.()
      invitationToken.set(undefined)
    },
    notice: notice.get,
    organizationId: () => options.organizationId(),
    nextPageAvailable: () => nextPageToken.get() !== undefined,
    pageNext: () => {
      const token = nextPageToken.get()
      if (token === undefined) return
      pageTokens.set([...pageTokens.get(), token])
    },
    pagePrevious: () => pageTokens.set(pageTokens.get().slice(0, -1)),
    pendingId: pendingId.get,
    people: people.get,
    peopleQuery,
    previousPageAvailable: () => pageTokens.get().length > 0,
    realmAdministrator: () => options.realmAdministrator(),
    reload: () => void load(),
    scope,
    serviceAccountCreateSubmit: async (input: { displayName: string; scopes: string; userName: string }) => {
      validationMessage.set(undefined)
      const displayName = input.displayName.trim()
      const userName = input.userName.trim()
      if (displayName.length === 0 || userName.length === 0) {
        validationMessage.set(messageTranslate("admin.users.serviceAccountInvalid"))
        return false
      }
      const scopes = machineAdminScopeListParse(input.scopes)
      const request: MachineUserCreateRequest = {
        displayName,
        ...(scopes.length === 0 ? {} : { scopes: [...scopes] }),
        userName,
      }
      const created = await mutate("service-account:create", () => adapter.serviceAccountCreate(request))
      if (created === undefined) {
        // The page-level error is invisible inside the dialog; mirror it into the dialog channel.
        validationMessage.set(error.get() ?? messageTranslate("common.error"))
        return false
      }
      serviceAccounts.set([...serviceAccounts.get(), created.machineUser])
      status.set("ready")
      notice.set(messageTranslate("admin.users.serviceAccountCreated"))
      serviceSecret.set(created)
      return true
    },
    serviceAccounts: serviceAccounts.get,
    serviceNextPageAvailable: () => serviceNextPageToken.get() !== undefined,
    servicePageNext: () => {
      const token = serviceNextPageToken.get()
      if (token === undefined) return
      servicePageTokens.set([...servicePageTokens.get(), token])
    },
    servicePagePrevious: () => servicePageTokens.set(servicePageTokens.get().slice(0, -1)),
    servicePreviousPageAvailable: () => servicePageTokens.get().length > 0,
    serviceSecret: serviceSecret.get,
    serviceSecretAcknowledge: () => serviceSecret.set(undefined),
    reloading: pageReload.reloading,
    status: status.get,
    summary: summary.get,
    tab,
    userCreateSubmit: async (input: UserCreateRequest) => {
      validationMessage.set(undefined)
      const email = input.email.trim()
      const userName = input.userName.trim()
      const displayName = input.profile.displayName?.trim() ?? ""
      const firstName = input.profile.firstName?.trim() ?? ""
      const lastName = input.profile.lastName?.trim() ?? ""
      if (email.length < 3 || !email.includes("@") || userName.length === 0) {
        validationMessage.set(messageTranslate("admin.users.invalid"))
        return
      }
      const created = await mutate("user:create", () =>
        adapter.directoryUserCreate({
          email,
          profile: {
            ...(displayName.length === 0 ? {} : { displayName }),
            ...(firstName.length === 0 ? {} : { firstName }),
            ...(lastName.length === 0 ? {} : { lastName }),
          },
          userName,
        }),
      )
      if (created === undefined) {
        // The page-level error is invisible inside the dialog; mirror it into the dialog channel.
        validationMessage.set(error.get() ?? messageTranslate("common.error"))
        return
      }
      createdUser.set(created.user)
      notice.set(messageTranslate("admin.users.created", { userName: created.user.userName }))
      await load()
    },
    validationMessage: validationMessage.get,
  }
}

export type DirectoryAdminUsersPageState = ReturnType<typeof directoryAdminUsersPageStateCreate>
