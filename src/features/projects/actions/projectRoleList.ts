import { type Result } from "#result"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type { ListQuery } from "../../../platform/http/listQuerySchema.js"
import { listRowsPage } from "../../../platform/http/listRowsPage.js"
import { listSortByResolve } from "../../../platform/http/listSortByResolve.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import type { RealmSystemContext } from "../../realms/domain/realmSystemContext.js"
import type { RealmTenantContext } from "../../realms/domain/realmTenantContext.js"
import { projectRolePublicViewCreate } from "../domain/projectRolePublicViewCreate.js"
import { projectRepositoryCreate } from "../persistence/projectRepositoryCreate.js"
import type { ProjectRoleRow } from "../persistence/projectRoleTable.js"
import type { ProjectRole } from "../public/projectRoleSchema.js"
import { projectContextAuthorize } from "./projectContextAuthorize.js"

type ProjectRoleListOptions = {
  readonly context: RealmSystemContext | RealmTenantContext
  readonly database: StorageDatabase
  readonly realmId: string
  readonly projectId: string
  readonly query?: ListQuery
}

export function projectRoleList(
  options: ProjectRoleListOptions,
): Result<{ items: ProjectRole[]; nextPageToken?: string }> {
  const op = "projectRoleList"
  const repository = projectRepositoryCreate(options.database.db)
  const project = repository.projectGet(options.projectId)
  if (!project.success) return project
  if (project.data === null || project.data.realmId !== options.realmId || project.data.status !== "active")
    return resultErrorCodedCreate(op, "The project was not found.", "projects.not-found")
  const authorized = projectContextAuthorize({
    context: options.context,
    database: options.database,
    realmId: options.realmId,
    permission: "project.role.read",
    project: project.data,
  })
  if (!authorized.success) return authorized
  const rows = repository.projectRoleList(options.projectId)
  if (!rows.success) return rows
  return projectRolePageCreate(rows.data, options.query)
}

/** One page of already-authorized project role rows; shared by the single read and the project list include. */
export function projectRolePageCreate(
  rows: readonly ProjectRoleRow[],
  query?: ListQuery,
): Result<{ items: ProjectRole[]; nextPageToken?: string }> {
  const sortBy = listSortByResolve(query?.sortBy, ["createdAt", "id"], "createdAt")
  if (!sortBy.success) return sortBy
  const roles = rows.map(projectRolePublicViewCreate)
  return listRowsPage({
    idGet: (role) => role.id,
    query,
    rows: roles,
    sortValueGet: (role) => (sortBy.data === "id" ? role.id : role.createdAt),
  })
}
