import { createEffect, untrack } from "solid-js"
import type { Result, ResultErr } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import type { ConfirmRequest } from "../../../ui/confirm/confirmStateCreate.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionErrorDetailGet } from "../../../ui/production/productionErrorDetailGet.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import { productionPageReloadStateCreate } from "../../../ui/production/productionPageReloadStateCreate.js"
import type { OrganizationRoleId } from "../../organizations/public/organizationRoleIdSchema.js"
import type { ProjectRole } from "../../projects/public/projectRoleSchema.js"
import type { ProjectUserAssignment } from "../../projects/public/projectUserAssignmentSchema.js"
import type { Session } from "../../sessions/public/sessionSchema.js"
import type { Team } from "../../teams/public/teamSchema.js"
import type { UserAuthenticationMethods } from "../../users/public/userAuthenticationMethodsSchema.js"
import type { UserState } from "../../users/public/userStateSchema.js"
import type { UserVerificationState } from "../../users/public/userVerificationStateSchema.js"
import type { DirectoryEntryTeam } from "../public/directoryEntryTeamSchema.js"
import type { DirectoryInvitedBy } from "../public/directoryInvitedBySchema.js"
import type { DirectoryProjectAssignment } from "../public/directoryUserAccessSchema.js"
import type { DirectoryUserProfile, DirectoryUserProfileAdapter } from "./directoryUserProfileAdapter.js"
import { directoryUserProfilePermissionsResolve } from "./directoryUserProfilePermissions.js"

export type DirectoryUserProfileStatus = "loading" | "ready" | "empty" | "error" | "permission-denied" | "expired"

type FailedResult = ResultErr

type DirectoryUserProfilePageStateCreateOptions = {
  readonly actorOrganizationRoles: () => readonly OrganizationRoleId[]
  readonly actorRealmAdministrator: () => boolean
  readonly actorUserId: () => string | undefined
  /** Renders in-app destructive confirmations; without one destructive actions decline. */
  readonly confirm: (request: ConfirmRequest) => boolean | Promise<boolean>
  readonly organizationId: () => string
  readonly realmId: () => string
  readonly reloadKey?: () => string
  readonly userId: () => string | undefined
}

/**
 * Last-good profile content of one user in one organization: the profile, authentication method summary, active
 * sessions, and team. Form drafts, passwords, confirmations, and the picker data are never part of a snapshot.
 */
type DirectoryUserProfileMemorySnapshot = {
  readonly methods?: UserAuthenticationMethods
  readonly methodsStatus: "empty" | "ready"
  readonly profile?: DirectoryUserProfile
  readonly sessions: readonly Session[]
  readonly sessionsStatus: "empty" | "ready"
  readonly status: "empty" | "ready"
  readonly teams: readonly Team[]
  readonly userTeam?: DirectoryEntryTeam | null
}

/**
 * Only a 401 carrying a session code means the session is gone. A wrong password or any other refusal is not expiry.
 */
const sessionExpiredGet = (failure: FailedResult): boolean =>
  failure.statusCode === 401 &&
  (failure.code === "sessions.unauthorized" || failure.code === "sessions.authentication-required")

const failureStatusSelect = (failure: FailedResult): DirectoryUserProfileStatus => {
  if (sessionExpiredGet(failure) || failure.statusCode === 401) return "expired"
  if (failure.code?.endsWith(".forbidden") === true || failure.statusCode === 403) return "permission-denied"
  return "error"
}

/**
 * Adapter-agnostic state for the user profile page: the profile payload, authentication
 * methods, sessions, project roles for the assign dialog, plus every mutation the view
 * offers. Views read only from here, so production and demo render identically.
 */
export function directoryUserProfilePageStateCreate(
  adapter: DirectoryUserProfileAdapter,
  options: DirectoryUserProfilePageStateCreateOptions,
) {
  const status = createSignalObject<DirectoryUserProfileStatus>("loading")
  const error = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  /** Inline notice for a refused action with no dialog open (menu items, confirmations). */
  const actionError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const notice = createSignalObject<string | undefined>(undefined)
  const pendingId = createSignalObject<string | undefined>(undefined)
  const profile = createSignalObject<DirectoryUserProfile | undefined>(undefined)
  const methods = createSignalObject<UserAuthenticationMethods | undefined>(undefined)
  const methodsError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const methodsStatus = createSignalObject<"loading" | "ready" | "empty" | "error">("loading")
  const sessions = createSignalObject<readonly Session[]>([])
  const sessionsError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const sessionsStatus = createSignalObject<"loading" | "ready" | "empty" | "error">("loading")
  const projects = createSignalObject<
    readonly { readonly id: string; readonly name: string; readonly owned: boolean }[]
  >([])
  const teams = createSignalObject<readonly Team[]>([])
  const userTeam = createSignalObject<DirectoryEntryTeam | null | undefined>(undefined)
  const projectRoles = createSignalObject<readonly ProjectRole[]>([])
  const assignProjectId = createSignalObject("")
  const assignRoleKeys = createSignalObject<readonly string[]>([])
  const assignSearch = createSignalObject("")
  const formError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const profileDraft = createSignalObject<Record<string, string>>({})
  const password = createSignalObject("")
  const passwordConfirm = createSignalObject("")
  const deleteConfirm = createSignalObject("")
  const purgeConfirm = createSignalObject("")

  const pageReload = productionPageReloadStateCreate()
  /** Load failures and session expiry only: this replaces the page state. */
  const fail = (failure: FailedResult) => {
    error.set(productionErrorDetailGet(failure))
    status.set(failureStatusSelect(failure))
  }

  const methodsLoad = async (isCurrent: () => boolean = () => true) => {
    const userId = options.userId()
    if (userId === undefined) return
    const methodsResult = await adapter.authenticationMethodsGet(userId)
    if (!isCurrent()) return
    if (!methodsResult.success) {
      methodsError.set(productionErrorDetailGet(methodsResult))
      methodsStatus.set("error")
      return
    }
    methods.set(methodsResult.data)
    const current = methodsResult.data
    methodsStatus.set(
      !current.emailOtp.available &&
        current.passkeys.credentials.length === 0 &&
        !current.password.available &&
        !current.recoveryCodes.available &&
        !current.totp.enrolled
        ? "empty"
        : "ready",
    )
  }

  const load = async () => {
    const userId = options.userId()
    notice.set(undefined)
    actionError.set(undefined)
    if (userId === undefined || userId.length === 0) {
      error.set({ message: messageTranslate("admin.userProfile.missingId") })
      return status.set("error")
    }
    // The same user in the same organization is the identity of the content; the realm and subject scope the store.
    const identity = `${options.organizationId()}:${userId}`
    // A revisit restores the stored profile at once and refetches behind it; a refetch of the same user keeps the
    // last-good profile visible (dimmed); another user shows loading.
    if (!pageReload.shows(identity)) {
      const snapshot = productionPageMemory.get<DirectoryUserProfileMemorySnapshot>(identity, "")
      if (snapshot !== undefined) {
        profile.set(snapshot.profile)
        methods.set(snapshot.methods)
        methodsStatus.set(snapshot.methodsStatus)
        sessions.set([...snapshot.sessions])
        sessionsStatus.set(snapshot.sessionsStatus)
        teams.set([...snapshot.teams])
        userTeam.set(snapshot.userTeam)
        pageReload.show(identity)
        status.set(snapshot.status)
      }
    }
    const attempt = pageReload.start(
      identity,
      status.get() === "ready" || status.get() === "empty" || pageReload.shows(identity),
    )
    if (!attempt.keepContent) {
      status.set("loading")
      userTeam.set(undefined)
    }
    error.set(undefined)
    try {
      await loadContent(userId, attempt)
    } finally {
      attempt.finish(status.get() === "ready" || status.get() === "empty")
      // A load with a failed side list is not stored: its error must come from a fresh load, not a snapshot.
      const settled = status.get()
      if (
        attempt.isCurrent() &&
        (settled === "ready" || settled === "empty") &&
        methodsStatus.get() !== "error" &&
        sessionsStatus.get() !== "error"
      ) {
        productionPageMemory.set(identity, "", {
          methods: methods.get(),
          methodsStatus: methodsStatus.get() === "empty" ? "empty" : "ready",
          profile: profile.get(),
          sessions: sessions.get(),
          sessionsStatus: sessionsStatus.get() === "empty" ? "empty" : "ready",
          status: settled,
          teams: teams.get(),
          userTeam: userTeam.get(),
        } satisfies DirectoryUserProfileMemorySnapshot)
      }
    }
  }

  const loadContent = async (userId: string, attempt: { readonly isCurrent: () => boolean }) => {
    const [userResult, , sessionsResult, teamResult, teamsResult] = await Promise.all([
      adapter.userGet(userId),
      methodsLoad(attempt.isCurrent),
      adapter.sessionsList(userId),
      adapter.userTeamGet(userId),
      adapter.teamList(),
    ])
    if (!attempt.isCurrent()) return
    if (!userResult.success) return fail(userResult)
    profile.set(userResult.data)
    if (teamResult.success) userTeam.set(teamResult.data.team)
    if (teamsResult.success) teams.set([...teamsResult.data.items])
    if (sessionsResult.success) {
      sessions.set(sessionsResult.data.filter((session) => session.revokedAt === null))
      sessionsStatus.set(sessions.get().length === 0 ? "empty" : "ready")
    } else {
      sessionsError.set(productionErrorDetailGet(sessionsResult))
      sessionsStatus.set("error")
    }
    status.set(userResult.data.user === undefined ? "empty" : "ready")
  }

  /** Runs one mutation with its pending id; the caller decides how a refusal is shown. */
  const mutateResult = async <T>(id: string, operation: () => Promise<Result<T>>): Promise<Result<T>> => {
    pendingId.set(id)
    const result = await operation()
    pendingId.set(undefined)
    return result
  }

  /** A refused mutation with no dialog open: an inline notice near the page; a lost session still expires the page. */
  const refusalShow = (failure: FailedResult) => {
    if (sessionExpiredGet(failure)) return fail(failure)
    notice.set(undefined)
    actionError.set(productionErrorDetailGet(failure))
  }

  /**
   * A refused mutation of an open dialog (or an inline form): shown through the form error and keeps the profile and
   * the dialog on screen. A lost session still takes the page to its expired state, since no dialog can retry that.
   */
  const dialogRefusalShow = (failure: FailedResult) => {
    if (sessionExpiredGet(failure)) return fail(failure)
    formError.set(productionErrorDetailGet(failure))
  }

  const mutate = async <T>(id: string, operation: () => Promise<Result<T>>): Promise<T | undefined> => {
    actionError.set(undefined)
    const result = await mutateResult(id, operation)
    if (result.success) return result.data
    refusalShow(result)
    return undefined
  }

  /** `mutate` for the submit of an open dialog. */
  const dialogMutate = async <T>(id: string, operation: () => Promise<Result<T>>): Promise<T | undefined> => {
    const result = await mutateResult(id, operation)
    if (result.success) return result.data
    dialogRefusalShow(result)
    return undefined
  }

  /** `dialogMutate` for `Result<void>` mutations, whose successful data is `undefined`. */
  const dialogMutateVoid = async (id: string, operation: () => Promise<Result<void>>): Promise<boolean> => {
    const result = await mutateResult(id, operation)
    if (result.success) return true
    dialogRefusalShow(result)
    return false
  }

  /**
   * Success check for `Result<void>` mutations, whose successful data is `undefined` and must
   * not read as failure (user deletion, realm-admin changes, session revocation). A refusal is an inline notice.
   */
  const mutateVoid = async (id: string, operation: () => Promise<Result<void>>): Promise<boolean> => {
    actionError.set(undefined)
    const result = await mutateResult(id, operation)
    if (result.success) return true
    refusalShow(result)
    return false
  }

  createEffect(
    () => `${options.userId() ?? ""}:${options.realmId()}:${options.organizationId()}:${options.reloadKey?.() ?? ""}`,
    () => void untrack(load),
  )

  const confirmed = async (request: ConfirmRequest) => (await options.confirm(request)) === true

  const profileReload = async () => {
    const userId = options.userId()
    if (userId === undefined) return
    const result = await adapter.userGet(userId)
    if (!result.success) return fail(result)
    profile.set(result.data)
    const teamResult = await adapter.userTeamGet(userId)
    if (teamResult.success) userTeam.set(teamResult.data.team)
  }

  const teamScopeGet = (): "admin" | "leader" | "none" => {
    if (permissions().manageOrganizationRole) return "admin"
    const actor = options.actorUserId()
    if (actor === undefined) return "none"
    const current = userTeam.get()
    if (current !== undefined && current !== null) {
      const leading = teams.get().find((team) => team.id === current.id)
      if (leading !== undefined && leading.leader.userId === actor) return "leader"
      return "none"
    }
    if (teams.get().some((team) => team.leader.userId === actor)) return "leader"
    return "none"
  }

  const invitedByGet = (): DirectoryInvitedBy | null | undefined => {
    const memberships = profile.get()?.access?.memberships ?? []
    const membership = memberships.find((item) => item.organizationId === options.organizationId())
    return membership?.invitedBy
  }

  const teamAssignSubmit = async (teamId: string | null): Promise<boolean> => {
    const userId = options.userId()
    const user = profile.get()?.user
    if (userId === undefined || user === undefined) return false
    formError.set(undefined)
    const current = userTeam.get()
    if (teamId === null) {
      if (current === undefined || current === null) return true
      const leading = teams.get().find((team) => team.id === current.id)
      if (leading !== undefined && leading.leader.userId === userId) {
        formError.set({ message: messageTranslate("admin.teams.removeLeaderDenied") })
        return false
      }
      const unassigned = await mutateResult(`team:unassign:${current.id}:${userId}`, () =>
        adapter.teamMemberUnassign(current.id, userId),
      )
      if (!unassigned.success) {
        if (sessionExpiredGet(unassigned)) fail(unassigned)
        else
          formError.set(
            unassigned.code === "teams.leader-conflict"
              ? { ...productionErrorDetailGet(unassigned), message: messageTranslate("admin.teams.removeLeaderDenied") }
              : productionErrorDetailGet(unassigned),
          )
        return false
      }
      userTeam.set(null)
      notice.set(messageTranslate("admin.userProfile.teamRemoved", { name: user.userName }))
      return true
    }
    const assignedResult = await mutateResult(`team:assign:${teamId}:${userId}`, () =>
      adapter.teamMemberAssign(teamId, { userId }),
    )
    if (!assignedResult.success) {
      if (sessionExpiredGet(assignedResult)) fail(assignedResult)
      else
        formError.set(
          assignedResult.code === "teams.leader-conflict"
            ? { ...productionErrorDetailGet(assignedResult), message: messageTranslate("admin.teams.leaderConflict") }
            : productionErrorDetailGet(assignedResult),
        )
      return false
    }
    const assigned = assignedResult.data
    const assignedTeam = teams.get().find((team) => team.id === teamId)
    userTeam.set(
      assignedTeam === undefined
        ? { id: teamId, name: assigned.team.name, slug: assigned.team.slug }
        : { id: assignedTeam.id, name: assignedTeam.name, slug: assignedTeam.slug },
    )
    notice.set(messageTranslate("admin.userProfile.teamSaved"))
    return true
  }

  const permissions = () => directoryUserProfilePermissionsResolve(actor(), permissionTarget())

  const targetRoles = (): readonly OrganizationRoleId[] | undefined => {
    const memberships = profile.get()?.access?.memberships ?? []
    const membership = memberships.find((item) => item.organizationId === options.organizationId())
    return membership?.roles
  }
  const permissionTarget = () => ({
    realmAdministrator: profile.get()?.access?.realmAdministrator ?? false,
    roles: targetRoles(),
  })
  const actor = () => ({
    organizationRoles: [...options.actorOrganizationRoles()],
    realmAdministrator: options.actorRealmAdministrator(),
  })

  const organizationMembership = () => {
    const memberships = profile.get()?.access?.memberships ?? []
    return memberships.find((item) => item.organizationId === options.organizationId())
  }

  const assignmentGroups = (): readonly DirectoryProjectAssignment[] => profile.get()?.access?.projectAssignments ?? []

  const assignmentFor = (assignmentId: string): { assignment: DirectoryProjectAssignment } | undefined => {
    const assignment = assignmentGroups().find((item) => item.assignmentId === assignmentId)
    return assignment === undefined ? undefined : { assignment }
  }

  return {
    actorGet: actor,
    assignProjectId: assignProjectId,
    assignRoleKeysGet: assignRoleKeys.get,
    assignRoleToggle: (key: string) => {
      const current = assignRoleKeys.get()
      assignRoleKeys.set(current.includes(key) ? current.filter((item) => item !== key) : [...current, key])
    },
    assignRolesLoad: async (projectId: string) => {
      assignProjectId.set(projectId)
      assignRoleKeys.set(assignmentGroups().find((item) => item.projectId === projectId)?.roleKeys ?? [])
      const result = await adapter.projectRoleList(projectId)
      if (!result.success) {
        formError.set(productionErrorDetailGet(result))
        return
      }
      projectRoles.set([...result.data])
    },
    assignRolesSave: async () => {
      const userId = options.userId()
      const projectId = assignProjectId.get()
      if (userId === undefined || projectId.length === 0) return false
      formError.set(undefined)
      const existing = assignmentGroups().find((item) => item.projectId === projectId)
      if (existing === undefined) {
        const created = await dialogMutate(`assignment:create:${projectId}`, () =>
          adapter.assignmentCreate(projectId, { roleKeys: [...assignRoleKeys.get()], userId }),
        )
        if (created === undefined) return false
      } else {
        const updated = await dialogMutate(`assignment:update:${existing.assignmentId}`, () =>
          adapter.assignmentUpdate(projectId, existing.assignmentId, { roleKeys: [...assignRoleKeys.get()] }),
        )
        if (updated === undefined) return false
      }
      notice.set(messageTranslate("admin.userProfile.projectRolesSaved"))
      await profileReload()
      return true
    },
    assignSearchGet: assignSearch.get,
    assignSearchSet: assignSearch.set,
    assignmentFor,
    assignmentGroups,
    assignmentRemove: async (assignmentId: string, projectName: string) => {
      const userId = options.userId()
      if (userId === undefined) return
      const accepted = await confirmed({
        message: messageTranslate("admin.userProfile.projectRolesRemoveConfirm", { projectName }),
        title: messageTranslate("admin.userProfile.projectRolesRemove"),
      })
      if (!accepted) return
      const found = assignmentGroups().find((item) => item.assignmentId === assignmentId)
      if (found === undefined) return
      const removed = await mutate(`assignment:remove:${assignmentId}`, () =>
        adapter.assignmentRemove(found.projectId, assignmentId),
      )
      if (removed === undefined) return
      notice.set(messageTranslate("admin.userProfile.projectRolesRemoved"))
      await profileReload()
    },
    deleteConfirmGet: deleteConfirm.get,
    deleteConfirmSet: deleteConfirm.set,
    deleteSubmit: async () => {
      const userId = options.userId()
      const user = profile.get()?.user
      if (userId === undefined || user === undefined) return false
      formError.set(undefined)
      if (deleteConfirm.get().trim() !== user.userName) {
        formError.set({ message: messageTranslate("admin.userProfile.deleteConfirmMismatch") })
        return false
      }
      if (!(await dialogMutateVoid(`user:delete:${userId}`, () => adapter.userDelete(userId)))) return false
      notice.set(messageTranslate("admin.userProfile.deleted", { userName: user.userName }))
      return true
    },
    purgeConfirmGet: purgeConfirm.get,
    purgeConfirmSet: purgeConfirm.set,
    purgeSubmit: async () => {
      const userId = options.userId()
      const user = profile.get()?.user
      if (userId === undefined || user === undefined) return false
      formError.set(undefined)
      if (purgeConfirm.get().trim() !== user.userName) {
        formError.set({ message: messageTranslate("admin.userProfile.deleteConfirmMismatch") })
        return false
      }
      if (!(await dialogMutateVoid(`user:purge:${userId}`, () => adapter.userPurge(userId)))) return false
      notice.set(messageTranslate("admin.userProfile.purged", { userName: user.userName }))
      return true
    },
    actionErrorGet: actionError.get,
    errorGet: error.get,
    formErrorClear: () => formError.set(undefined),
    formErrorGet: formError.get,
    lifecycleSet: async (state: UserState) => {
      const userId = options.userId()
      const user = profile.get()?.user
      if (userId === undefined || user === undefined) return
      const key =
        state === "active" && user.state === "locked"
          ? "admin.userProfile.unlockConfirm"
          : state === "active"
            ? "admin.userProfile.reactivateConfirm"
            : state === "suspended"
              ? "admin.userProfile.suspendConfirm"
              : "admin.userProfile.deactivateConfirm"
      const accepted = await confirmed({ message: messageTranslate(key, { userName: user.userName }) })
      if (!accepted) return
      const updated = await mutate(`user:lifecycle:${userId}`, () => adapter.userLifecycleSet(userId, { state }))
      if (updated === undefined) return
      profile.set(updated)
      const done =
        state === "active" && user.state === "locked"
          ? "admin.userProfile.unlocked"
          : state === "active"
            ? "admin.userProfile.reactivated"
            : state === "suspended"
              ? "admin.userProfile.suspended"
              : "admin.userProfile.deactivated"
      notice.set(messageTranslate(done, { userName: user.userName }))
    },
    membershipAdd: async () => {
      const userId = options.userId()
      const user = profile.get()?.user
      if (userId === undefined || user === undefined) return
      const created = await mutate(`membership:create:${userId}`, () =>
        adapter.membershipCreate(options.organizationId(), { roles: ["member"], userId }),
      )
      if (created === undefined) return
      notice.set(messageTranslate("admin.userProfile.membershipAdded", { userName: user.userName }))
      await profileReload()
    },
    methodsGet: methods.get,
    methodsErrorGet: methodsError.get,
    methodsRefresh: () => methodsLoad(),
    methodsReload: () => void load(),
    methodsStatusGet: methodsStatus.get,
    passkeyRevoke: async (credentialId: string) => {
      const userId = options.userId()
      const user = profile.get()?.user
      if (userId === undefined || user === undefined) return
      const accepted = await confirmed({
        message: messageTranslate("admin.userProfile.passkeyRevokeConfirm", { userName: user.userName }),
      })
      if (!accepted) return
      if (!(await mutateVoid(`user:passkey:${credentialId}`, () => adapter.passkeyRevoke(userId, credentialId)))) return
      notice.set(messageTranslate("admin.userProfile.passkeyRevoked"))
      await methodsLoad()
    },
    recoveryCodesInvalidate: async () => {
      const userId = options.userId()
      const user = profile.get()?.user
      if (userId === undefined || user === undefined) return
      const accepted = await confirmed({
        message: messageTranslate("admin.userProfile.recoveryCodesInvalidateConfirm", { userName: user.userName }),
      })
      if (!accepted) return
      if (!(await mutateVoid(`user:recovery-codes:${userId}`, () => adapter.recoveryCodesInvalidate(userId)))) return
      notice.set(messageTranslate("admin.userProfile.recoveryCodesInvalidated"))
      await methodsLoad()
    },
    totpRemove: async () => {
      const userId = options.userId()
      const user = profile.get()?.user
      if (userId === undefined || user === undefined) return
      const accepted = await confirmed({
        message: messageTranslate("admin.userProfile.totpRemoveConfirm", { userName: user.userName }),
      })
      if (!accepted) return
      if (!(await mutateVoid(`user:totp:${userId}`, () => adapter.totpRemove(userId)))) return
      notice.set(messageTranslate("admin.userProfile.totpRemoved"))
      await methodsLoad()
    },
    noticeGet: notice.get,
    organizationMembershipGet: organizationMembership,
    organizationRoleSingleSet: async (role: OrganizationRoleId) => {
      const membership = organizationMembership()
      if (membership === undefined) return
      if (role === "owner" && !actor().realmAdministrator && !actor().organizationRoles.includes("owner")) return
      const updated = await mutate(`membership:role:${membership.membershipId}`, () =>
        adapter.membershipUpdate(options.organizationId(), membership.membershipId, { roles: [role] }),
      )
      if (updated === undefined) return
      notice.set(messageTranslate("admin.userProfile.organizationRoleChanged"))
      await profileReload()
    },
    passwordGet: password.get,
    passwordSet: password.set,
    passwordConfirmGet: passwordConfirm.get,
    passwordConfirmSet: passwordConfirm.set,
    passwordSubmit: async () => {
      const userId = options.userId()
      if (userId === undefined) return false
      formError.set(undefined)
      if (password.get().length < 8) {
        formError.set({ message: messageTranslate("admin.userProfile.passwordTooShort") })
        return false
      }
      if (password.get() !== passwordConfirm.get()) {
        formError.set({ message: messageTranslate("admin.userProfile.passwordMismatch") })
        return false
      }
      const changed = await dialogMutate(`password:set:${userId}`, () => adapter.passwordSet(userId, password.get()))
      if (changed === undefined) return false
      password.set("")
      passwordConfirm.set("")
      notice.set(messageTranslate("admin.userProfile.passwordSaved"))
      return true
    },
    pendingIdGet: pendingId.get,
    permissionsGet: () => directoryUserProfilePermissionsResolve(actor(), permissionTarget()),
    profileGet: profile.get,
    profileDraftGet: profileDraft.get,
    profileDraftSet: (key: string, value: string) => profileDraft.set({ ...profileDraft.get(), [key]: value }),
    profileEditLoad: (user: { profile: Record<string, string | undefined>; userName: string }) => {
      profileDraft.set({
        displayName: user.profile.displayName ?? "",
        firstName: user.profile.firstName ?? "",
        lastName: user.profile.lastName ?? "",
        nickName: user.profile.nickName ?? "",
        preferredLanguage: user.profile.preferredLanguage ?? "",
      })
    },
    profileSave: async () => {
      const userId = options.userId()
      if (userId === undefined) return false
      formError.set(undefined)
      // Fields the admin did not touch (e.g. the dialog was opened from a `?dialog=` URL) keep
      // their stored value instead of being cleared.
      const stored = profile.get()?.user?.profile
      const draft = {
        displayName: profileDraft.get().displayName ?? stored?.displayName ?? "",
        firstName: profileDraft.get().firstName ?? stored?.firstName ?? "",
        lastName: profileDraft.get().lastName ?? stored?.lastName ?? "",
        nickName: profileDraft.get().nickName ?? stored?.nickName ?? "",
        preferredLanguage: profileDraft.get().preferredLanguage ?? stored?.preferredLanguage ?? "",
      }
      const displayName = draft.displayName.trim()
      if (displayName.length === 0) {
        formError.set({ message: messageTranslate("admin.users.displayNameRequired") })
        return false
      }
      const updated = await dialogMutate(`user:profile:${userId}`, () =>
        adapter.userProfileUpdate(userId, {
          displayName,
          firstName: draft.firstName.trim() || null,
          lastName: draft.lastName.trim() || null,
          nickName: draft.nickName.trim() || null,
          preferredLanguage: draft.preferredLanguage.trim() || null,
        }),
      )
      if (updated === undefined) return false
      profile.set(updated)
      notice.set(messageTranslate("admin.userProfile.profileSaved"))
      return true
    },
    projectsGet: projects.get,
    projectsEnsure: async () => {
      if (projects.get().length > 0) return
      const result = await adapter.projectList()
      if (!result.success) {
        formError.set(productionErrorDetailGet(result))
        return
      }
      const organizationId = options.organizationId()
      projects.set(
        result.data.map((project) => ({
          id: project.id,
          name: project.name,
          owned: project.organizationId === organizationId,
        })),
      )
    },
    projectsLoad: async () => {
      const result = await adapter.projectList()
      if (!result.success) {
        formError.set(productionErrorDetailGet(result))
        return
      }
      const organizationId = options.organizationId()
      projects.set(
        result.data.map((project) => ({
          id: project.id,
          name: project.name,
          owned: project.organizationId === organizationId,
        })),
      )
    },
    projectRolesGet: projectRoles.get,
    realmAdministratorGrant: async () => {
      const userId = options.userId()
      const user = profile.get()?.user
      if (userId === undefined || user === undefined) return
      const accepted = await confirmed({
        message: messageTranslate("admin.userProfile.makeRealmAdminConfirm", { userName: user.userName }),
      })
      if (!accepted) return
      if (!(await mutateVoid(`realm-admin:grant:${userId}`, () => adapter.realmAdministratorGrant(userId)))) return
      notice.set(messageTranslate("admin.userProfile.makeRealmAdminDone", { userName: user.userName }))
      await profileReload()
    },
    realmAdministratorRevoke: async () => {
      const userId = options.userId()
      const user = profile.get()?.user
      if (userId === undefined || user === undefined) return
      const accepted = await confirmed({
        message: messageTranslate("admin.userProfile.removeRealmAdminConfirm", { userName: user.userName }),
      })
      if (!accepted) return
      if (!(await mutateVoid(`realm-admin:revoke:${userId}`, () => adapter.realmAdministratorRevoke(userId)))) return
      notice.set(messageTranslate("admin.userProfile.removeRealmAdminDone", { userName: user.userName }))
      await profileReload()
    },
    reload: () => void load(),
    sessionsGet: sessions.get,
    sessionsErrorGet: sessionsError.get,
    sessionsReload: () => void load(),
    sessionsStatusGet: sessionsStatus.get,
    sessionRevoke: async (sessionId: string) => {
      const userId = options.userId()
      const user = profile.get()?.user
      if (userId === undefined || user === undefined) return
      const accepted = await confirmed({
        message: messageTranslate("admin.userProfile.sessionsRevokeConfirm"),
      })
      if (!accepted) return
      if (!(await mutateVoid(`session:revoke:${sessionId}`, () => adapter.sessionRevoke(userId, sessionId)))) return
      sessions.set(sessions.get().filter((session) => session.id !== sessionId))
      sessionsStatus.set(sessions.get().length === 0 ? "empty" : "ready")
      notice.set(messageTranslate("admin.userProfile.sessionsRevoked"))
    },
    sessionsRevokeAll: async () => {
      const userId = options.userId()
      const user = profile.get()?.user
      if (userId === undefined || user === undefined) return
      const accepted = await confirmed({
        message: messageTranslate("admin.userProfile.revokeAllConfirm", { userName: user.userName }),
      })
      if (!accepted) return
      if (!(await mutateVoid(`session:revoke-all:${userId}`, () => adapter.sessionRevokeAll(userId)))) return
      sessions.set([])
      sessionsStatus.set("empty")
      notice.set(messageTranslate("admin.userProfile.revokeAllDone"))
    },
    reloadingGet: pageReload.reloading,
    statusGet: status.get,
    invitedByGet,
    targetRolesGet: targetRoles,
    leaderTeamsGet: (): readonly Team[] => {
      const actor = options.actorUserId()
      if (actor === undefined) return []
      return teams.get().filter((team) => team.leader.userId === actor)
    },
    teamAssignSubmit,
    teamScopeGet,
    teamsGet: teams.get,
    userTeamGet: userTeam.get,
    verificationOverrideSet: async (state: UserVerificationState) => {
      const userId = options.userId()
      const user = profile.get()?.user
      if (userId === undefined || user === undefined) return
      const key =
        state === "verified"
          ? "admin.userProfile.verificationOverrideVerifyConfirm"
          : "admin.userProfile.verificationOverrideUnverifyConfirm"
      const accepted = await confirmed({ message: messageTranslate(key, { email: user.email }) })
      if (!accepted) return
      const updated = await mutate(`user:verification:${userId}`, () => adapter.verificationSet(userId, { state }))
      if (updated === undefined) return
      profile.set(updated)
      const done =
        state === "verified"
          ? "admin.userProfile.verificationOverrideVerified"
          : "admin.userProfile.verificationOverrideUnverified"
      notice.set(messageTranslate(done, { email: user.email }))
    },
    verificationResend: async () => {
      const userId = options.userId()
      const user = profile.get()?.user
      if (userId === undefined || user === undefined) return
      formError.set(undefined)
      const listed = await adapter.emailList(userId)
      if (!listed.success) {
        formError.set(productionErrorDetailGet(listed))
        return
      }
      const target =
        listed.data.items.find((item) => item.isPrimary) ?? listed.data.items.find((item) => item.email === user.email)
      if (target === undefined) {
        formError.set({ message: messageTranslate("admin.userProfile.emailMissing") })
        return
      }
      const accepted = await confirmed({
        message: messageTranslate("admin.userProfile.resendVerificationConfirm", { email: target.email }),
      })
      if (!accepted) return
      const sent = await mutate(`user:verification-resend:${userId}`, () =>
        adapter.resendVerification(userId, target.id),
      )
      if (sent === undefined) return
      notice.set(messageTranslate("admin.userProfile.resendVerificationDone", { email: target.email }))
    },
    userAssignmentOf: (assignment: DirectoryProjectAssignment): ProjectUserAssignment => ({
      createdAt: 0,
      id: assignment.assignmentId,
      projectId: assignment.projectId,
      realmId: "",
      roleKeys: [...assignment.roleKeys],
      updatedAt: 0,
      userId: options.userId() ?? "",
    }),
  }
}

export type DirectoryUserProfilePageState = ReturnType<typeof directoryUserProfilePageStateCreate>
