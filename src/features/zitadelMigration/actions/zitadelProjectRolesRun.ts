import { type FileHandle, open } from "node:fs/promises"
import type { Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type { ZitadelProjectRolesSourceClient } from "../client/zitadelProjectRolesSourceClientCreate.js"
import type { ZitadelProjectRolesTargetClient } from "../client/zitadelProjectRolesTargetClientCreate.js"
import {
  type ZitadelProjectRolesPlanEntry,
  zitadelProjectRolesPlanCreate,
  type ZitadelProjectRolesTargetProject,
  type ZitadelProjectRolesTargetUser,
} from "../domain/zitadelProjectRolesPlanCreate.js"
import { zitadelProjectRolesReportMask } from "../domain/zitadelProjectRolesReportMask.js"
import type { ZitadelProjectRolesMapping } from "../public/zitadelProjectRolesMappingSchema.js"

type ZitadelProjectRolesRunOptions = {
  readonly source: ZitadelProjectRolesSourceClient
  readonly target: ZitadelProjectRolesTargetClient
  readonly realmId: string
  readonly mapping: ZitadelProjectRolesMapping
  /** ZITADEL user IDs; empty selects all. */
  readonly sourceUserIds?: readonly string[]
  /** ZITADEL project IDs; empty selects all. */
  readonly sourceProjectIds?: readonly string[]
  /** Without it, the run is a preview and writes nothing. */
  readonly apply?: { readonly journalPath: string }
}

export async function zitadelProjectRolesRun(options: ZitadelProjectRolesRunOptions) {
  // Planning and writing use exact values; everything that leaves this function is masked.
  return zitadelProjectRolesReportMask(await projectRolesTransfer(options))
}

async function projectRolesTransfer(options: ZitadelProjectRolesRunOptions) {
  const { source, target, mapping } = options

  const organizationIds = await source.organizationIdsList()
  if (!organizationIds.success) return organizationIds
  const allGrants = await source.userGrantsList(organizationIds.data)
  if (!allGrants.success) return allGrants
  const selectedUsers = new Set(options.sourceUserIds ?? [])
  const selectedProjects = new Set(options.sourceProjectIds ?? [])
  const grants = allGrants.data.filter(
    (grant) =>
      (selectedUsers.size === 0 || selectedUsers.has(grant.userId)) &&
      (selectedProjects.size === 0 || selectedProjects.has(grant.projectId)),
  )
  const grantedProjectIds = [...new Set(grants.map((grant) => grant.projectId))]
  const sourceProjectList = await source.projectsList(
    [...new Set([...grantedProjectIds, ...Object.keys(mapping.projects)])].sort(),
  )
  if (!sourceProjectList.success) return sourceProjectList
  const sourceProjects = new Map(sourceProjectList.data.map((project) => [project.id, project]))
  if (grantedProjectIds.some((id) => !sourceProjects.has(id)))
    return resultErrorCodedCreate(
      "zitadelProjectRolesRun",
      "The ZITADEL source export is incomplete (a granted project is not listed).",
      "zitadel-migration.source-incomplete",
    )

  const userList = await target.usersList()
  if (!userList.success) return userList
  const projectList = await target.projectsList()
  if (!projectList.success) return projectList
  const targetUsers = new Map<string, ZitadelProjectRolesTargetUser>(
    userList.data.map((user) => {
      const profile = user.profile
      const name = profile.displayName || `${profile.firstName ?? ""} ${profile.lastName ?? ""}`.trim()
      return [user.id, { id: user.id, name: name || user.userName, email: user.email }]
    }),
  )
  const projectsById = new Map(projectList.data.map((project) => [project.id, project]))

  for (const [sourceId, projectId] of Object.entries(mapping.projects)) {
    if (!sourceProjects.has(sourceId)) return mappingError(`ZITADEL project ${sourceId} does not exist.`)
    if (!projectsById.has(projectId))
      return mappingError(`Authworks project ${projectId} does not exist in the realm or is not readable.`)
  }
  const mappedUserIds = new Set<string>()
  for (const userId of Object.values(mapping.users)) {
    if (!targetUsers.has(userId)) return mappingError(`Authworks user ${userId} does not exist in the realm.`)
    if (mappedUserIds.has(userId)) return mappingError(`Two ZITADEL users are mapped to Authworks user ${userId}.`)
    mappedUserIds.add(userId)
  }

  const userIdResolve = (sourceUserId: string) => {
    const userId = Object.hasOwn(mapping.users, sourceUserId) ? mapping.users[sourceUserId] : sourceUserId
    return userId !== undefined && targetUsers.has(userId) ? userId : undefined
  }
  const projectIdResolve = (sourceProjectId: string) => {
    const projectId = Object.hasOwn(mapping.projects, sourceProjectId)
      ? mapping.projects[sourceProjectId]
      : sourceProjectId
    return projectId !== undefined && projectsById.has(projectId) ? projectId : undefined
  }
  const mergedSources = new Map<string, string[]>()
  for (const sourceId of new Set([...Object.keys(mapping.projects), ...grantedProjectIds])) {
    const projectId = projectIdResolve(sourceId)
    if (projectId !== undefined) mergedSources.set(projectId, [...(mergedSources.get(projectId) ?? []), sourceId])
  }
  const projectMergeWarnings = [...mergedSources]
    .filter(([, sourceIds]) => sourceIds.length > 1)
    .map(([projectId, sourceIds]) => ({
      message:
        "Several ZITADEL projects go into one Authworks project. Their role keys are merged, and equal keys " +
        "become one role. Check that this is intended before --apply.",
      projectId,
      projectName: projectsById.get(projectId)?.name ?? projectId,
      sourceProjects: sourceIds.sort().map((id) => ({ sourceProjectId: id, name: sourceProjects.get(id)?.name ?? id })),
    }))
  const claimedUserIds = new Map<string, string>()
  for (const grant of allGrants.data) {
    const userId = userIdResolve(grant.userId)
    if (userId === undefined) continue
    const claimedBy = claimedUserIds.get(userId)
    if (claimedBy !== undefined && claimedBy !== grant.userId)
      return mappingError(`ZITADEL users ${claimedBy} and ${grant.userId} both resolve to Authworks user ${userId}.`)
    claimedUserIds.set(userId, grant.userId)
  }

  const sourceUserList = await source.usersList([...new Set(grants.map((grant) => grant.userId))].sort())
  if (!sourceUserList.success) return sourceUserList
  const sourceUsers = new Map(sourceUserList.data.map((user) => [user.id, user]))

  const targetProjects = new Map<string, ZitadelProjectRolesTargetProject>()
  for (const grant of grants) {
    const projectId = projectIdResolve(grant.projectId)
    const project = projectId === undefined ? undefined : projectsById.get(projectId)
    if (project === undefined || targetProjects.has(project.id)) continue
    const active = project.status === "active"
    // Authworks answers "not found" for the roles and assignments of an inactive project.
    if (!active) {
      targetProjects.set(project.id, { id: project.id, name: project.name, active, roleKeys: [], assignments: [] })
      continue
    }
    const roles = await target.projectRolesList(project.id)
    if (!roles.success) return roles
    const assignments = await target.assignmentsList(project.id)
    if (!assignments.success) return assignments
    targetProjects.set(project.id, {
      id: project.id,
      name: project.name,
      active,
      roleKeys: roles.data.map((role) => role.key),
      assignments: assignments.data,
    })
  }

  const plan = zitadelProjectRolesPlanCreate({
    grants,
    sourceUsers,
    sourceProjects,
    userIdResolve,
    projectIdResolve,
    targetUsers,
    targetProjects,
  })

  const counts = { create: 0, "add-role-keys": 0, present: 0, skip: 0 }
  for (const entry of plan.entries) counts[entry.outcome] += 1
  const unmatched = (outcomeReason: "user-missing" | "project-missing") =>
    plan.entries.filter((entry) => entry.reason === outcomeReason)
  const userSuggestions = [...new Set(unmatched("user-missing").map((entry) => entry.sourceUserId))].map((id) => {
    const name = sourceUsers.get(id)?.name ?? id
    return {
      sourceUserId: id,
      name,
      candidates: [...targetUsers.values()]
        .filter((user) => nameNormalize(user.name) === nameNormalize(name))
        .map((user) => ({
          userId: user.id,
          name: user.name,
          ...(user.email === undefined ? {} : { email: user.email }),
        })),
    }
  })
  const projectSuggestions = [...new Set(unmatched("project-missing").flatMap((entry) => entry.sourceProjectIds))].map(
    (id) => {
      const name = sourceProjects.get(id)?.name ?? id
      return {
        sourceProjectId: id,
        name,
        candidates: [...projectsById.values()]
          .filter((project) => nameNormalize(project.name) === nameNormalize(name))
          .map((project) => ({ projectId: project.id, name: project.name })),
      }
    },
  )

  const report = {
    mode: options.apply === undefined ? ("preview" as const) : ("apply" as const),
    realmId: options.realmId,
    source: {
      organizationIds: organizationIds.data,
      grants: allGrants.data.length,
      selectedGrants: grants.length,
    },
    counts,
    projectMergeWarnings,
    entries: plan.entries,
    adminRoleWarnings: plan.warnings,
    suggestions: { users: userSuggestions, projects: projectSuggestions },
    selectionWithoutGrants: {
      sourceUserIds: [...selectedUsers].filter((id) => !grants.some((grant) => grant.userId === id)),
      sourceProjectIds: [...selectedProjects].filter((id) => !grants.some((grant) => grant.projectId === id)),
    },
  }
  if (options.apply === undefined) return resultCreate({ ...report, applied: 0, notApplied: 0 })

  const applied = await planApply(options, options.apply.journalPath, plan.entries)
  if (!applied.success) return applied
  return resultCreate({ ...report, ...applied.data })
}

async function planApply(
  options: ZitadelProjectRolesRunOptions,
  journalPath: string,
  entries: readonly ZitadelProjectRolesPlanEntry[],
): Promise<Result<{ applied: number; notApplied: number; failure?: Record<string, string> }>> {
  const op = "zitadelProjectRolesApply"
  let journal: FileHandle
  try {
    journal = await open(journalPath, "wx", 0o600)
  } catch (_error) {
    return resultErrorCodedCreate(
      op,
      "The journal file could not be created. It must not exist yet; nothing was written.",
      "zitadel-migration.write-failed",
    )
  }
  const journalWrite = async (line: Readonly<Record<string, unknown>>) => {
    await journal.write(`${JSON.stringify(line)}\n`)
    await journal.sync()
  }
  const writes = entries.filter((entry) => entry.outcome === "create" || entry.outcome === "add-role-keys")
  let applied = 0
  try {
    await journal.chmod(0o600)
    await journalWrite({ type: "header", version: 1, realmId: options.realmId, startedAt: new Date().toISOString() })
    for (const entry of writes) {
      const { projectId, userId } = entry
      if (projectId === undefined || userId === undefined) continue
      const record = {
        action: entry.outcome,
        projectId,
        userId,
        ...(entry.assignmentId === undefined ? {} : { assignmentId: entry.assignmentId }),
        previousRoleKeys: entry.previousRoleKeys,
        roleKeys: entry.resultRoleKeys,
      }
      const failed = (message: string) =>
        resultCreate({
          applied,
          notApplied: writes.length - applied,
          failure: { userId, projectId, message },
        })

      // The plan must still describe the target, otherwise stop instead of overwriting another change.
      const current = await options.target.assignmentsList(projectId)
      if (!current.success) return failed(current.errorMessage)
      const assignment = current.data.find((candidate) => candidate.userId === userId)
      const unchanged =
        entry.assignmentId === undefined
          ? assignment === undefined
          : assignment?.id === entry.assignmentId &&
            JSON.stringify([...assignment.roleKeys].sort()) === JSON.stringify(entry.previousRoleKeys)
      if (!unchanged) return failed("The assignment changed after planning. Nothing more was written; run again.")

      await journalWrite({ type: "intent", ...record })
      const written =
        entry.assignmentId === undefined
          ? await options.target.assignmentCreate(projectId, userId, entry.resultRoleKeys)
          : await options.target.assignmentUpdate(
              projectId,
              entry.assignmentId,
              entry.resultRoleKeys,
              entry.previousRoleKeys,
            )
      if (!written.success) {
        await journalWrite({ type: "failed", ...record })
        return failed(`${written.errorMessage} Check the assignment with a new preview before any further write.`)
      }
      await journalWrite({ type: "done", ...record, assignmentId: written.data.assignment.id })
      applied += 1
    }
    return resultCreate({ applied, notApplied: 0 })
  } catch (_error) {
    return resultErrorCodedCreate(
      op,
      `The journal could not be written after ${applied} assignments. Stopped; check with a new preview.`,
      "zitadel-migration.write-failed",
    )
  } finally {
    await journal.close()
  }
}

function mappingError(message: string): Result<never> {
  return resultErrorCodedCreate("zitadelProjectRolesRun", message, "zitadel-migration.mapping-invalid")
}

function nameNormalize(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")
}
