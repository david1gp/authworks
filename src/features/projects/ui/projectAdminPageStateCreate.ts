import { createEffect, untrack } from "solid-js"
import type { Result, ResultErr } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import type { ConfirmRequest } from "../../../ui/confirm/confirmStateCreate.js"
import type { MessageKey } from "../../../ui/i18n/model/messageKeySchema.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionErrorDetailGet } from "../../../ui/production/productionErrorDetailGet.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import { productionPageReloadStateCreate } from "../../../ui/production/productionPageReloadStateCreate.js"
import type { ProjectAccessResponse } from "../public/projectAccessResponseSchema.js"
import type { ProjectApplication } from "../public/projectApplicationSchema.js"
import type { ProjectGrant } from "../public/projectGrantSchema.js"
import type { ProjectListItem } from "../public/projectListItemSchema.js"
import type { ProjectListQuery } from "../public/projectListQuerySchema.js"
import type { ProjectRole } from "../public/projectRoleSchema.js"
import type { Project } from "../public/projectSchema.js"
import type { ProjectUserAssignment } from "../public/projectUserAssignmentSchema.js"
import type { ProjectAdminAdapter } from "./projectAdminAdapter.js"
import type { ProjectAdminScreen } from "./projectAdminScreenSchema.js"
import type { ProjectAdminStatus } from "./projectAdminStatusSchema.js"

type ProjectAdminOrganization = { readonly id: string; readonly name: string }
type FailedResult = { readonly code?: string; readonly errorMessage: string; readonly statusCode?: number }

/** Only a 401 carrying a session code ends the session; every other refusal stays with the action that failed. */
const sessionExpiredGet = (failure: FailedResult): boolean =>
  failure.statusCode === 401 &&
  (failure.code === "sessions.unauthorized" || failure.code === "sessions.authentication-required")

/**
 * Last-good content of one project screen. Holds only the records the screen displays: the one-time values of the
 * project forms (for example a created application's secret) are never part of a snapshot.
 */
type ProjectAdminMemorySnapshot = {
  readonly access?: ProjectAccessResponse
  readonly applications?: readonly ProjectApplication[]
  readonly assignments?: readonly ProjectUserAssignment[]
  readonly grants?: readonly ProjectGrant[]
  readonly nextPageToken?: string
  readonly organizations: readonly ProjectAdminOrganization[]
  readonly project?: Project
  readonly projects?: readonly ProjectListItem[]
  readonly roles?: readonly ProjectRole[]
}

type ProjectAdminPageStateCreateOptions = {
  readonly adapter: ProjectAdminAdapter
  readonly confirm: (request: ConfirmRequest) => boolean | Promise<boolean>
  readonly listSearch?: () => string
  readonly listStatus?: () => ProjectListQuery["status"]
  readonly organizationId: () => string | undefined
  readonly projectId: () => string | undefined
  readonly screen: () => ProjectAdminScreen
}

/**
 * Shared, adapter-agnostic state for every project administration screen.
 * Views read only from here, so production and demo render identically.
 */
export function projectAdminPageStateCreate(options: ProjectAdminPageStateCreateOptions) {
  const adapter = options.adapter
  const status = createSignalObject<ProjectAdminStatus>("loading")
  const error = createSignalObject<string | undefined>(undefined)
  const notice = createSignalObject<string | undefined>(undefined)
  const pendingId = createSignalObject<string | undefined>(undefined)
  const projects = createSignalObject<readonly ProjectListItem[]>([])
  const project = createSignalObject<Project | undefined>(undefined)
  const applications = createSignalObject<readonly ProjectApplication[]>([])
  const assignments = createSignalObject<readonly ProjectUserAssignment[]>([])
  const grants = createSignalObject<readonly ProjectGrant[]>([])
  const roles = createSignalObject<readonly ProjectRole[]>([])
  const organizations = createSignalObject<readonly ProjectAdminOrganization[]>([])
  const access = createSignalObject<ProjectAccessResponse | undefined>(undefined)
  const nextPageToken = createSignalObject<string | undefined>(undefined)
  const pageTokens = createSignalObject<readonly string[]>([])
  /** Inline notice for a refused action on the page (menu items, confirmations, inline forms). */
  const actionError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  /** Refused submit of an open dialog: shown inside the dialog, which stays open for a retry. */
  const dialogError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)

  const pageReload = productionPageReloadStateCreate()
  /** Load failures and session expiry only: this replaces the page state. */
  const fail = (result: FailedResult) => {
    error.set(result.errorMessage)
    if (sessionExpiredGet(result)) return status.set("expired")
    if (result.statusCode === 403 || result.code?.endsWith(".forbidden")) return status.set("permission-denied")
    if (result.code?.endsWith(".tenant-mismatch")) return status.set("cross-tenant")
    status.set("error")
  }

  // A refetch of the same screen (and project) keeps the last-good content visible; any other load shows the
  // full loading state so a different project never shows the previous one.
  const memoryQuery = (screen: ProjectAdminScreen) =>
    screen === "projects"
      ? JSON.stringify({
          organizationId: options.organizationId() ?? "",
          search: options.listSearch?.().trim() ?? "",
          status: options.listStatus?.() ?? "",
          pageToken: pageTokens.get().at(-1) ?? "",
        })
      : ""

  const memoryApply = (screen: ProjectAdminScreen, snapshot: ProjectAdminMemorySnapshot) => {
    organizations.set([...snapshot.organizations])
    if (screen === "projects") {
      projects.set([...(snapshot.projects ?? [])])
      nextPageToken.set(snapshot.nextPageToken)
      return
    }
    project.set(snapshot.project)
    applications.set([...(snapshot.applications ?? [])])
    assignments.set([...(snapshot.assignments ?? [])])
    grants.set([...(snapshot.grants ?? [])])
    roles.set([...(snapshot.roles ?? [])])
    access.set(snapshot.access)
  }

  const load = async () => {
    const screen = options.screen()
    const identity = screen === "projects" ? screen : `${screen}:${options.projectId() ?? ""}`
    const query = memoryQuery(screen)
    // Revisits render the last-good content at once (dimmed by the reload region) and refetch behind it.
    if (!pageReload.shows(identity)) {
      const snapshot = productionPageMemory.get<ProjectAdminMemorySnapshot>(identity, query)
      if (snapshot !== undefined) {
        memoryApply(screen, snapshot)
        pageReload.show(identity)
        status.set("ready")
      }
    }
    const attempt = pageReload.start(identity, status.get() === "ready" || pageReload.shows(identity))
    if (!attempt.keepContent) status.set("loading")
    error.set(undefined)
    actionError.set(undefined)
    notice.set(undefined)
    try {
      await loadContent(screen, attempt)
    } finally {
      attempt.finish(status.get() === "ready")
    }
  }

  const loadContent = async (screen: ProjectAdminScreen, attempt: { readonly isCurrent: () => boolean }) => {
    const currentProjectId = options.projectId()

    if (screen === "projects") {
      const search = options.listSearch?.().trim() ?? ""
      const pageToken = pageTokens.get().at(-1)
      const [listed, organizationList] = await Promise.all([
        adapter.projectList({
          organizationId: options.organizationId(),
          ...(search.length === 0 ? {} : { search }),
          ...(options.listStatus?.() === undefined ? {} : { status: options.listStatus?.() }),
          ...(pageToken === undefined ? {} : { pageToken }),
        }),
        adapter.organizations(),
      ])
      if (!attempt.isCurrent()) return
      if (!listed.success) return fail(listed)
      if (organizationList.success) organizations.set(organizationList.data)
      projects.set(listed.data.items)
      nextPageToken.set(listed.data.nextPageToken)
      productionPageMemory.set("projects", memoryQuery(screen), {
        nextPageToken: listed.data.nextPageToken,
        organizations: organizations.get(),
        projects: listed.data.items,
      } satisfies ProjectAdminMemorySnapshot)
      return status.set(listed.data.items.length === 0 ? "empty" : "ready")
    }

    if (currentProjectId === undefined) {
      error.set(messageTranslate("admin.projects.missingId"))
      return status.set("error")
    }

    const [current, applicationList, assignmentList, grantList, roleList, accessCheck, organizationList] =
      await Promise.all([
        adapter.projectGet(currentProjectId),
        adapter.applicationList(currentProjectId),
        adapter.assignmentList(currentProjectId),
        adapter.grantList(currentProjectId),
        adapter.roleList(currentProjectId),
        adapter.projectAccessCheck(currentProjectId),
        adapter.organizations(),
      ])
    if (!attempt.isCurrent()) return
    if (!current.success) return fail(current)
    if (!applicationList.success) return fail(applicationList)
    if (!assignmentList.success) return fail(assignmentList)
    if (!grantList.success) return fail(grantList)
    if (!roleList.success) return fail(roleList)
    if (!accessCheck.success) return fail(accessCheck)
    if (organizationList.success) organizations.set(organizationList.data)
    project.set(current.data)
    applications.set(applicationList.data.items)
    assignments.set(assignmentList.data.items)
    grants.set(grantList.data.items)
    roles.set(roleList.data.items)
    access.set(accessCheck.data)
    productionPageMemory.set(`${screen}:${currentProjectId}`, "", {
      access: accessCheck.data,
      applications: applicationList.data.items,
      assignments: assignmentList.data.items,
      grants: grantList.data.items,
      organizations: organizations.get(),
      project: current.data,
      roles: roleList.data.items,
    } satisfies ProjectAdminMemorySnapshot)
    status.set("ready")
  }

  // Every destructive guard awaits the same in-app prompt, so cancel is always non-destructive.
  // A guard may name the action so the prompt is project-specific rather than generic.
  const confirmed = async (
    key: MessageKey,
    labels?: { readonly acceptKey: MessageKey; readonly titleKey: MessageKey },
  ) =>
    (await options.confirm({
      message: messageTranslate(key),
      ...(labels === undefined
        ? {}
        : { acceptLabel: messageTranslate(labels.acceptKey), title: messageTranslate(labels.titleKey) }),
    })) === true

  /** A refused action with no dialog open: an inline notice; a lost session still expires the page. */
  const refusalShow = (result: ResultErr) => {
    if (sessionExpiredGet(result)) return fail(result)
    actionError.set(productionErrorDetailGet(result))
  }

  const mutate = async <T>(id: string, operation: () => Promise<Result<T>>): Promise<T | undefined> => {
    pendingId.set(id)
    actionError.set(undefined)
    const result = await operation()
    pendingId.set(undefined)
    if (!result.success) {
      refusalShow(result)
      return undefined
    }
    return result.data
  }

  /** `mutate` for the submit of an open dialog: the refusal is shown in the dialog and the dialog stays open. */
  const dialogMutate = async <T>(id: string, operation: () => Promise<Result<T>>): Promise<T | undefined> => {
    pendingId.set(id)
    dialogError.set(undefined)
    const result = await operation()
    pendingId.set(undefined)
    if (!result.success) {
      if (sessionExpiredGet(result)) fail(result)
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
      `${options.screen()}:${options.projectId() ?? ""}:${options.organizationId() ?? ""}:${pageTokens.get().length}:${listSignature()}`,
    () =>
      untrack(() => {
        if (options.screen() === "projects" && appliedListSignature.get() !== listSignature()) {
          appliedListSignature.set(listSignature())
          if (pageTokens.get().length > 0) {
            pageTokens.set([])
            return
          }
        }
        void untrack(load)
      }),
  )

  return {
    access: access.get,
    applicationCreate: async (projectId: string, name: string, applicationType: "api" | "oidc" | "saml") => {
      const created = await dialogMutate("application:create", () =>
        adapter.applicationCreate(projectId, { applicationType, name }),
      )
      if (created === undefined) return false
      applications.set([...applications.get(), created])
      notice.set(created.name)
      status.set("ready")
      return true
    },
    applicationLifecycleSet: async (
      projectId: string,
      applicationId: string,
      nextStatus: "active" | "inactive" | "removed",
    ) => {
      if (nextStatus === "removed" && !(await confirmed("admin.projects.applications.removeConfirm"))) return
      const updated = await mutate(`application:${applicationId}`, () =>
        adapter.applicationLifecycleSet(projectId, applicationId, { status: nextStatus }),
      )
      if (updated === undefined) return
      applications.set(applications.get().map((item) => (item.id === applicationId ? updated : item)))
      notice.set(updated.name)
    },
    applications: applications.get,
    assignmentCreate: async (projectId: string, userId: string, roleKeys: readonly string[]) => {
      const created = await dialogMutate("assignment:create", () =>
        adapter.assignmentCreate(projectId, { roleKeys: [...roleKeys], userId }),
      )
      if (created === undefined) return false
      assignments.set([...assignments.get(), created])
      notice.set(created.userId)
      status.set("ready")
      return true
    },
    assignmentRemove: async (projectId: string, assignmentId: string) => {
      if (!(await confirmed("admin.projects.assignments.removeConfirm"))) return
      const removed = await mutate(`assignment:${assignmentId}`, () =>
        adapter.assignmentRemove(projectId, assignmentId),
      )
      if (removed === undefined) return
      assignments.set(assignments.get().filter((item) => item.id !== assignmentId))
      notice.set(assignmentId)
    },
    assignmentUpdate: async (projectId: string, assignmentId: string, roleKeys: readonly string[]) => {
      const updated = await dialogMutate(`assignment:${assignmentId}`, () =>
        adapter.assignmentUpdate(projectId, assignmentId, { roleKeys: [...roleKeys] }),
      )
      if (updated === undefined) return false
      assignments.set(assignments.get().map((item) => (item.id === assignmentId ? updated : item)))
      notice.set(updated.userId)
      return true
    },
    actionErrorGet: actionError.get,
    assignments: assignments.get,
    dialogErrorClear: () => dialogError.set(undefined),
    dialogErrorGet: dialogError.get,
    error: error.get,
    grantCreate: async (projectId: string, grantedOrganizationId: string, roleKeys: readonly string[]) => {
      const created = await dialogMutate("grant:create", () =>
        adapter.grantCreate(projectId, { grantedOrganizationId, roleKeys: [...roleKeys] }),
      )
      if (created === undefined) return false
      grants.set([...grants.get(), created])
      notice.set(created.id)
      status.set("ready")
      return true
    },
    grantDelete: async (projectId: string, grantId: string) => {
      if (!(await confirmed("admin.projects.grants.revokeConfirm"))) return
      const deleted = await mutate(`grant:${grantId}`, () => adapter.grantDelete(projectId, grantId))
      if (deleted === undefined) return
      const remaining = grants.get().filter((item) => item.id !== grantId)
      grants.set(remaining)
      notice.set(grantId)
    },
    grantLifecycleSet: async (projectId: string, grantId: string, nextStatus: "active" | "inactive" | "removed") => {
      const updated = await mutate(`grant:${grantId}`, () =>
        adapter.grantLifecycleSet(projectId, grantId, { status: nextStatus }),
      )
      if (updated === undefined) return
      grants.set(grants.get().map((item) => (item.id === grantId ? updated : item)))
      notice.set(updated.id)
    },
    grants: grants.get,
    hasNextPage: () => nextPageToken.get() !== undefined,
    hasPreviousPage: () => pageTokens.get().length > 0,
    notice: notice.get,
    organizationName: (id: string) => organizations.get().find((item) => item.id === id)?.name ?? id,
    organizations: organizations.get,
    pageNext: () => {
      const token = nextPageToken.get()
      if (token === undefined) return
      pageTokens.set([...pageTokens.get(), token])
    },
    pagePrevious: () => pageTokens.set(pageTokens.get().slice(0, -1)),
    pendingId: pendingId.get,
    permissionRoles: () => adapter.permissionRoles(),
    project: project.get,
    projectCreate: async (name: string, organizationId: string) => {
      const created = await dialogMutate("project:create", () => adapter.projectCreate({ name, organizationId }))
      if (created === undefined) return false
      projects.set([...projects.get(), { ...created }])
      notice.set(created.name)
      status.set("ready")
      return true
    },
    projectDelete: async (projectId: string) => {
      const accepted = await confirmed("admin.projects.deleteConfirm", {
        acceptKey: "admin.projects.deleteConfirmAccept",
        titleKey: "admin.projects.deleteConfirmTitle",
      })
      if (!accepted) return false
      const deleted = await dialogMutate(`project:${projectId}`, () => adapter.projectDelete(projectId))
      if (deleted === undefined) return false
      projects.set(projects.get().filter((item) => item.id !== projectId))
      return true
    },
    projectLifecycleSet: async (projectId: string, nextStatus: "active" | "inactive" | "removed") => {
      if (
        nextStatus === "removed" &&
        !(await confirmed("admin.projects.lifecycle.removeConfirm", {
          acceptKey: "admin.projects.lifecycle.removeConfirmAccept",
          titleKey: "admin.projects.lifecycle.removeConfirmTitle",
        }))
      ) {
        return
      }
      const updated = await mutate(`project:${projectId}`, () =>
        adapter.projectLifecycleSet(projectId, { status: nextStatus }),
      )
      if (updated === undefined) return
      project.set(updated)
      projects.set(projects.get().map((item) => (item.id === projectId ? { ...updated } : item)))
      notice.set(updated.name)
    },
    /** Rename submitted from the rename dialog: a refusal stays in that dialog. */
    projectRename: async (
      projectId: string,
      input: {
        readonly authorizationRequired: boolean
        readonly name: string
        readonly projectAccessRequired: boolean
      },
    ) => {
      const updated = await dialogMutate(`project:${projectId}`, () => adapter.projectUpdate(projectId, input))
      if (updated === undefined) return false
      project.set(updated)
      notice.set(updated.name)
      return true
    },
    projectOwned: () => {
      const current = project.get()
      if (current === undefined) return true
      return current.organizationId === options.organizationId()
    },
    projectFaviconHref: (projectId: string) => adapter.projectFaviconHref?.(projectId),
    projects: projects.get,
    projectUpdate: async (
      projectId: string,
      input: {
        readonly authorizationRequired: boolean
        readonly name: string
        readonly projectAccessRequired: boolean
      },
    ) => {
      const updated = await mutate(`project:${projectId}`, () => adapter.projectUpdate(projectId, input))
      if (updated === undefined) return false
      project.set(updated)
      notice.set(updated.name)
      return true
    },
    reload: () => void load(),
    roleCreate: async (projectId: string, key: string, displayName: string, group?: string) => {
      const created = await dialogMutate("role:create", () =>
        adapter.roleCreate(projectId, { displayName, ...(group === undefined ? {} : { group }), key }),
      )
      if (created === undefined) return false
      roles.set([...roles.get(), created])
      notice.set(created.key)
      status.set("ready")
      return true
    },
    roleDelete: async (projectId: string, roleId: string) => {
      if (!(await confirmed("admin.projects.roles.deleteConfirm"))) return
      const deleted = await mutate(`role:${roleId}`, () => adapter.roleDelete(projectId, roleId))
      if (deleted === undefined) return
      const remaining = roles.get().filter((item) => item.id !== roleId)
      roles.set(remaining)
    },
    reloading: pageReload.reloading,
    roles: roles.get,
    status: status.get,
  }
}

export type ProjectAdminPageState = ReturnType<typeof projectAdminPageStateCreate>
