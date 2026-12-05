import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { organizationMembershipAccessList } from "../../organizations/actions/organizationMembershipAccessList.js"
import { realmAdministratorIs } from "../../realms/server/realmAdministratorIs.js"
import { userRepositoryCreate } from "../../users/persistence/userRepositoryCreate.js"
import { projectRepositoryCreate } from "../persistence/projectRepositoryCreate.js"
import type { ProjectAccessLoaders } from "./projectAccessDecide.js"

type ProjectAccessLoadersOptions = {
  readonly actorId: string
  readonly database: StorageDatabase
  readonly realmId: string
  /**
   * `project`: each lookup queries only the project it is asked about (single-project checks).
   * `realm`: realm-wide lists are read once per loader set and filtered in memory (batch checks).
   */
  readonly scope: "project" | "realm"
}

export function projectAccessLoadersCreate(options: ProjectAccessLoadersOptions): ProjectAccessLoaders {
  const repository = projectRepositoryCreate(options.database.db)
  const administrator = memoize(() =>
    realmAdministratorIs({ database: options.database, realmId: options.realmId, userId: options.actorId }),
  )
  const actorUser = memoize(() => userRepositoryCreate(options.database.db).userGet(options.realmId, options.actorId))
  const memberships = memoize(() =>
    organizationMembershipAccessList({ database: options.database, realmId: options.realmId, userId: options.actorId }),
  )
  const realmGrants = memoize(() => repository.projectGrantListByRealm(options.realmId))
  const realmAssignments = memoize(() => repository.projectUserAssignmentListByUser(options.realmId, options.actorId))
  const realmRoles = memoize(() => repository.projectRoleListByRealm(options.realmId))
  const realmScoped = options.scope === "realm"
  return {
    administrator,
    actorUser,
    memberships,
    grants: (projectId) => {
      if (!realmScoped) return repository.projectGrantList(projectId)
      const grants = realmGrants()
      if (!grants.success) return grants
      return resultCreate(grants.data.filter((grant) => grant.projectId === projectId))
    },
    assignment: (projectId) => {
      if (!realmScoped)
        return repository.projectUserAssignmentGetByProjectUser(options.realmId, projectId, options.actorId)
      const assignments = realmAssignments()
      if (!assignments.success) return assignments
      return resultCreate(assignments.data.find((assignment) => assignment.projectId === projectId) ?? null)
    },
    roles: (projectId) => {
      if (!realmScoped) return repository.projectRoleList(projectId)
      const roles = realmRoles()
      if (!roles.success) return roles
      return resultCreate(roles.data.filter((role) => role.projectId === projectId))
    },
  }
}

function memoize<T>(load: () => T): () => T {
  let cached: { value: T } | undefined
  return () => {
    cached ??= { value: load() }
    return cached.value
  }
}
