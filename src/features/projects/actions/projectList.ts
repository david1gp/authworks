import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { listRowsPage } from "../../../platform/http/listRowsPage.js"
import { listSortByResolve } from "../../../platform/http/listSortByResolve.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import type { RealmSystemContext } from "../../realms/domain/realmSystemContext.js"
import type { RealmTenantContext } from "../../realms/domain/realmTenantContext.js"
import { projectPublicViewCreate } from "../domain/projectPublicViewCreate.js"
import { projectRepositoryCreate } from "../persistence/projectRepositoryCreate.js"
import type { ProjectRow } from "../persistence/projectTable.js"
import type { ProjectListItem } from "../public/projectListItemSchema.js"
import type { ProjectListQuery } from "../public/projectListQuerySchema.js"
import type { ProjectRole } from "../public/projectRoleSchema.js"
import { type ProjectAccessLoaders, projectAccessDecide } from "./projectAccessDecide.js"
import { projectAccessLoadersCreate } from "./projectAccessLoadersCreate.js"
import { projectRolePageCreate } from "./projectRoleList.js"

type ProjectRolesIncludeFields = { readonly roles: ProjectRole[]; readonly rolesNextPageToken?: string }

type ProjectListOptions = {
  readonly context: RealmSystemContext | RealmTenantContext
  readonly database: StorageDatabase
  readonly query?: ProjectListQuery
  readonly realmId: string
  readonly organizationId?: string
  readonly grantedToOrganizationId?: string
}

/** Same first-page size the directory roles screen reads per project. */
const projectListRolesPageSize = 100

export function projectList(options: ProjectListOptions): Result<{ items: ProjectListItem[]; nextPageToken?: string }> {
  const op = "projectList"
  if (options.context.kind === "tenant" && options.context.realmId !== options.realmId)
    return resultErrorCodedCreate(
      op,
      "The projects are not available in this tenant context.",
      "projects.tenant-mismatch",
    )
  const sortBy = listSortByResolve(options.query?.sortBy, ["createdAt", "id"], "createdAt")
  if (!sortBy.success) return sortBy
  const organizationFilter = options.organizationId ?? options.grantedToOrganizationId
  const repository = projectRepositoryCreate(options.database.db)
  const rows = repository.projectList(options.realmId)
  if (!rows.success) return rows
  const grantedProjectIds = new Set<string>()
  if (organizationFilter !== undefined) {
    const grants = repository.projectGrantActiveListByGrantedOrganization(options.realmId, organizationFilter)
    if (!grants.success) return grants
    for (const grant of grants.data) grantedProjectIds.add(grant.projectId)
  }
  const status = options.query?.status ?? "active"
  const search = options.query?.search?.trim().toLowerCase()
  // Actor-level access facts (realm admin, memberships, grants, assignments) are loaded once per call.
  const tenant =
    options.context.kind === "tenant"
      ? {
          context: options.context,
          loaders: projectAccessLoadersCreate({
            actorId: options.context.actorId,
            database: options.database,
            realmId: options.realmId,
            scope: "realm",
          }),
        }
      : undefined
  const views: { project: ProjectListItem; row: ProjectRow }[] = []
  for (const project of rows.data) {
    if (project.status === "removed") continue
    if (status !== "all" && project.status !== status) continue
    if (search !== undefined && search.length > 0) {
      if (!`${project.name} ${project.id}`.toLowerCase().includes(search)) continue
    }
    if (
      organizationFilter !== undefined &&
      project.organizationId !== organizationFilter &&
      !grantedProjectIds.has(project.id)
    )
      continue
    if (tenant === undefined) {
      views.push({ project: projectPublicViewCreate(project), row: project })
      continue
    }
    const authorized = projectAccessDecide({
      context: tenant.context,
      loaders: tenant.loaders,
      permission: "project.read",
      project,
      realmId: options.realmId,
    })
    if (authorized.success) views.push({ project: projectPublicViewCreate(project), row: project })
  }
  const page = listRowsPage({
    idGet: (entry) => entry.project.id,
    query: options.query,
    rows: views,
    sortValueGet: (entry) => (sortBy.data === "id" ? entry.project.id : entry.project.createdAt),
  })
  if (!page.success) return page
  const pageIds = page.data.items.map((entry) => entry.project.id)
  const roleCounts = repository.projectRoleCountByProject(pageIds)
  if (!roleCounts.success) return roleCounts
  const applicationCounts = repository.projectApplicationCountByProject(pageIds)
  if (!applicationCounts.success) return applicationCounts
  const roleCountByProject = new Map(roleCounts.data.map((entry) => [entry.projectId, entry.total]))
  const applicationCountByProject = new Map(applicationCounts.data.map((entry) => [entry.projectId, entry.total]))
  const includeRoles = options.query?.include === "roles"
  const items: ProjectListItem[] = []
  for (const entry of page.data.items) {
    let roles: ProjectRolesIncludeFields | undefined
    if (includeRoles) {
      const read = projectRolesIncludeRead({
        database: options.database,
        realmId: options.realmId,
        row: entry.row,
        tenant,
      })
      if (!read.success) return read
      roles = read.data
    }
    items.push({
      ...entry.project,
      applicationCount: applicationCountByProject.get(entry.project.id) ?? 0,
      roleCount: roleCountByProject.get(entry.project.id) ?? 0,
      ...(roles === undefined ? {} : roles),
    })
  }
  return resultCreate({
    ...(page.data.nextPageToken === undefined ? {} : { nextPageToken: page.data.nextPageToken }),
    items,
  })
}

/**
 * The first page of one project's roles for `include=roles`. Authorization is the roles endpoint's
 * (`project.role.read` on that project, evaluated with the same batched loaders as the list). A project
 * the actor may see but not read roles for yields no roles, so the list still succeeds.
 */
function projectRolesIncludeRead(options: {
  readonly database: StorageDatabase
  readonly realmId: string
  readonly row: ProjectRow
  readonly tenant: { readonly context: RealmTenantContext; readonly loaders: ProjectAccessLoaders } | undefined
}): Result<ProjectRolesIncludeFields | undefined> {
  // The standalone roles endpoint answers 404 for a project that is not active.
  if (options.row.status !== "active") return resultCreate(undefined)
  if (options.tenant !== undefined) {
    const decision = projectAccessDecide({
      context: options.tenant.context,
      loaders: options.tenant.loaders,
      permission: "project.role.read",
      project: options.row,
      realmId: options.realmId,
    })
    if (!decision.success) return resultCreate(undefined)
  }
  const rows = projectRepositoryCreate(options.database.db).projectRoleList(options.row.id)
  if (!rows.success) return rows
  const page = projectRolePageCreate(rows.data, { pageSize: projectListRolesPageSize })
  if (!page.success) return page
  return resultCreate({
    roles: page.data.items,
    ...(page.data.nextPageToken === undefined ? {} : { rolesNextPageToken: page.data.nextPageToken }),
  })
}
