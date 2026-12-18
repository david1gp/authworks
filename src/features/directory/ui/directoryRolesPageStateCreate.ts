import { createEffect, untrack } from "solid-js"
import type { Result } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import type { ConfirmRequest } from "../../../ui/confirm/confirmStateCreate.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionErrorDetailGet } from "../../../ui/production/productionErrorDetailGet.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import { productionPageReloadStateCreate } from "../../../ui/production/productionPageReloadStateCreate.js"
import type { OrganizationRole } from "../../organizations/public/organizationRoleSchema.js"
import type { ProjectRoleCreateRequest } from "../../projects/public/projectRoleCreateRequestSchema.js"
import type { ProjectRole } from "../../projects/public/projectRoleSchema.js"
import type { ProjectRoleUpdateRequest } from "../../projects/public/projectRoleUpdateRequestSchema.js"
import type { DirectoryOrganizationUserSummary } from "../public/directoryOrganizationUserSummarySchema.js"
import type { DirectoryRolesAdapter, DirectoryRolesProjectEntry } from "./directoryRolesAdapter.js"
import type { DirectoryRolesCache } from "./directoryRolesCacheSchema.js"
import { directorySessionExpiredGet } from "./directorySessionExpiredGet.js"

export type DirectoryRolesStatus =
  "loading" | "ready" | "empty" | "error" | "permission-denied" | "cross-tenant" | "expired"

/**
 * Adapter-agnostic roles page state: organization summary plus every project of
 * the active organization with its roles. The last successful response is kept in
 * the in-memory page store (never on disk), so revisits render instantly, then refresh.
 */
export function directoryRolesPageStateCreate(options: {
  readonly adapter: DirectoryRolesAdapter
  /** Identifies the roles dataset (realm, organization, and any demo state); a change reloads the page. */
  readonly cacheKey: () => string
  readonly canManage: () => boolean
  readonly confirm: (request: ConfirmRequest) => boolean | Promise<boolean>
  readonly organizationId: () => string
}) {
  const status = createSignalObject<DirectoryRolesStatus>("loading")
  const error = createSignalObject<string | undefined>(undefined)
  const notice = createSignalObject<string | undefined>(undefined)
  /** Refused inline action (role delete): shown on the page, the page stays. */
  const actionRefusal = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  /** Refused submit of the open role dialog: shown inside the dialog, the dialog stays open. */
  const formRefusal = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const pendingId = createSignalObject<string | undefined>(undefined)
  const summary = createSignalObject<DirectoryOrganizationUserSummary | undefined>(undefined)
  const organizationRoles = createSignalObject<readonly OrganizationRole[]>([])
  const entries = createSignalObject<readonly DirectoryRolesProjectEntry[]>([])
  const organizationId = () => options.organizationId()

  const pageReload = productionPageReloadStateCreate()
  /** Load failures only: this replaces the page state. */
  const fail = (failure: { readonly code?: string; readonly errorMessage: string; readonly statusCode?: number }) => {
    error.set(failure.errorMessage)
    if (directorySessionExpiredGet(failure)) return status.set("expired")
    if (failure.statusCode === 403 || failure.code?.endsWith(".forbidden")) return status.set("permission-denied")
    if (failure.code?.endsWith(".tenant-mismatch")) return status.set("cross-tenant")
    status.set("error")
  }

  // A refetch keeps the shown content visible and only dims it; a first load without shown content shows the full
  // loading state. A revisit restores the last-good roles from the in-memory store before the refetch.
  const load = async () => {
    const identity = options.cacheKey()
    if (!pageReload.shows(identity)) {
      const snapshot = productionPageMemory.get<DirectoryRolesCache>(identity, "")
      if (snapshot !== undefined) {
        summary.set(snapshot.summary)
        organizationRoles.set(snapshot.organizationRoles)
        entries.set(snapshot.entries)
        pageReload.show(identity)
        status.set("ready")
      }
    }
    const attempt = pageReload.start(identity, status.get() === "ready" || pageReload.shows(identity))
    if (!attempt.keepContent) {
      status.set("loading")
      error.set(undefined)
    }
    notice.set(undefined)
    try {
      await loadContent(attempt)
    } finally {
      attempt.finish(status.get() === "ready")
    }
  }

  const loadContent = async (attempt: { readonly isCurrent: () => boolean }) => {
    const [summaryResult, roleResult, projectResult] = await Promise.all([
      options.adapter.userSummary(),
      options.adapter.organizationRoleList(),
      options.adapter.projectList(),
    ])
    if (!attempt.isCurrent()) return
    if (!summaryResult.success) return fail(summaryResult)
    if (!roleResult.success) return fail(roleResult)
    if (!projectResult.success) return fail(projectResult)
    // Roles arrive with their projects in the one list request. A project whose roles the actor may not read
    // carries none; that denial fails the whole page, as the former separate bulk role read did.
    if (projectResult.data.some((project) => project.roles === undefined))
      return fail({ code: "projects.forbidden", errorMessage: messageTranslate("admin.common.permission") })
    const loaded: DirectoryRolesProjectEntry[] = projectResult.data.map(
      ({ roles, rolesNextPageToken: _rolesNextPageToken, ...project }) => ({
        owned: project.organizationId === organizationId(),
        project,
        roles: [...(roles ?? [])],
      }),
    )
    summary.set(summaryResult.data)
    organizationRoles.set([...roleResult.data])
    const snapshot: DirectoryRolesCache = {
      entries: loaded.map((entry) => ({ ...entry, roles: [...entry.roles] })),
      organizationRoles: [...roleResult.data],
      summary: summaryResult.data,
    }
    entries.set(loaded)
    productionPageMemory.set(options.cacheKey(), "", snapshot)
    if (loaded.length === 0) return status.set("empty")
    status.set("ready")
  }

  /** A refused mutation shows inline or inside the open dialog; only a lost session expires the page. */
  const mutate = async <T>(
    id: string,
    operation: () => Promise<Result<T>>,
    channel: "action" | "form",
  ): Promise<T | undefined> => {
    pendingId.set(id)
    if (channel === "form") formRefusal.set(undefined)
    else actionRefusal.set(undefined)
    const result = await operation()
    pendingId.set(undefined)
    if (!result.success) {
      if (directorySessionExpiredGet(result)) fail(result)
      else if (channel === "form") formRefusal.set(productionErrorDetailGet(result))
      else actionRefusal.set(productionErrorDetailGet(result))
      return undefined
    }
    return result.data
  }

  const applyCreatedRole = (projectId: string, role: ProjectRole) => {
    entries.set(
      entries.get().map((entry) =>
        entry.project.id === projectId
          ? {
              ...entry,
              project: { ...entry.project, roleCount: entry.roles.length + 1 },
              roles: [...entry.roles, role],
            }
          : entry,
      ),
    )
    status.set("ready")
  }

  createEffect(
    () => options.cacheKey(),
    () => untrack(() => void load()),
  )

  return {
    canManage: options.canManage,
    entries: entries.get,
    entry: (projectId: string) => entries.get().find((entry) => entry.project.id === projectId),
    actionRefusal: actionRefusal.get,
    error: error.get,
    formRefusal: formRefusal.get,
    memberCount: (roleId: string) => summary.get()?.roles[roleId as keyof DirectoryOrganizationUserSummary["roles"]],
    notice: notice.get,
    organizationId,
    organizationRoles: organizationRoles.get,
    pendingId: pendingId.get,
    reload: () => void load(),
    reloading: pageReload.reloading,
    roleCreate: async (projectId: string, input: ProjectRoleCreateRequest) => {
      const created = await mutate("role:create", () => options.adapter.projectRoleCreate(projectId, input), "form")
      if (created === undefined) return false
      applyCreatedRole(projectId, created)
      notice.set(created.key)
      return true
    },
    roleDelete: async (projectId: string, roleId: string) => {
      const confirmed = await options.confirm({
        acceptLabel: messageTranslate("admin.roles.projects.deleteConfirmAccept"),
        message: messageTranslate("admin.roles.projects.deleteConfirm"),
        title: messageTranslate("admin.roles.projects.deleteConfirmTitle"),
      })
      if (!confirmed) return
      const deleted = await mutate(
        `role:${roleId}`,
        () => options.adapter.projectRoleDelete(projectId, roleId),
        "action",
      )
      if (deleted === undefined) return
      entries.set(
        entries.get().map((entry) =>
          entry.project.id === projectId
            ? {
                ...entry,
                project: { ...entry.project, roleCount: Math.max(0, entry.roles.length - 1) },
                roles: entry.roles.filter((role) => role.id !== roleId),
              }
            : entry,
        ),
      )
      notice.set(roleId)
    },
    roleUpdate: async (projectId: string, roleId: string, input: ProjectRoleUpdateRequest) => {
      const updated = await mutate(
        `role:${roleId}`,
        () => options.adapter.projectRoleUpdate(projectId, roleId, input),
        "form",
      )
      if (updated === undefined) return false
      entries.set(
        entries
          .get()
          .map((entry) =>
            entry.project.id === projectId
              ? { ...entry, roles: entry.roles.map((role) => (role.id === roleId ? updated : role)) }
              : entry,
          ),
      )
      notice.set(updated.key)
      return true
    },
    status: status.get,
    summary: summary.get,
  }
}

export type DirectoryRolesPageState = ReturnType<typeof directoryRolesPageStateCreate>
