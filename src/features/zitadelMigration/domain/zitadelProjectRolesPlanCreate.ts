import { zitadelProjectRolesRoleKeyAdminLikeIs } from "./zitadelProjectRolesRoleKeyAdminLikeIs.js"
import { zitadelProjectRolesTextMask } from "./zitadelProjectRolesTextMask.js"

export type ZitadelProjectRolesGrant = {
  readonly id: string
  readonly userId: string
  readonly projectId: string
  readonly roleKeys: readonly string[]
  readonly active: boolean
}

export type ZitadelProjectRolesSourceUser = {
  readonly id: string
  readonly name: string
  readonly email?: string
  readonly machine: boolean
}

export type ZitadelProjectRolesSourceProject = {
  readonly id: string
  readonly name: string
  readonly active: boolean
}

export type ZitadelProjectRolesTargetUser = { readonly id: string; readonly name: string; readonly email?: string }

export type ZitadelProjectRolesTargetProject = {
  readonly id: string
  readonly name: string
  readonly active: boolean
  readonly roleKeys: readonly string[]
  readonly assignments: readonly {
    readonly id: string
    readonly userId: string
    readonly roleKeys: readonly string[]
  }[]
}

export type ZitadelProjectRolesSkipReason =
  | "inactive-grant"
  | "machine-account"
  | "user-missing"
  | "source-project-inactive"
  | "project-missing"
  | "project-inactive"
  | "role-key-missing"
  | "role-key-email"

export type ZitadelProjectRolesPlanEntry = {
  readonly outcome: "create" | "add-role-keys" | "present" | "skip"
  readonly reason?: ZitadelProjectRolesSkipReason
  readonly sourceUserId: string
  readonly userId?: string
  readonly userName: string
  readonly email?: string
  readonly sourceProjectIds: readonly string[]
  readonly projectId?: string
  readonly projectName: string
  readonly sourceRoleKeys: readonly string[]
  readonly assignmentId?: string
  readonly previousRoleKeys: readonly string[]
  readonly addedRoleKeys: readonly string[]
  readonly resultRoleKeys: readonly string[]
  /** Keys the assignment already has that no ZITADEL grant contains. They are kept. */
  readonly extraRoleKeys: readonly string[]
  readonly missingRoleKeys?: readonly string[]
}

type ZitadelProjectRolesPlanCreateOptions = {
  readonly grants: readonly ZitadelProjectRolesGrant[]
  readonly sourceUsers: ReadonlyMap<string, ZitadelProjectRolesSourceUser>
  readonly sourceProjects: ReadonlyMap<string, ZitadelProjectRolesSourceProject>
  readonly userIdResolve: (sourceUserId: string) => string | undefined
  readonly projectIdResolve: (sourceProjectId: string) => string | undefined
  readonly targetUsers: ReadonlyMap<string, ZitadelProjectRolesTargetUser>
  readonly targetProjects: ReadonlyMap<string, ZitadelProjectRolesTargetProject>
}

/** Pure planning shared by the preview and the apply run. It only ever adds assignments and role keys. */
export function zitadelProjectRolesPlanCreate(options: ZitadelProjectRolesPlanCreateOptions) {
  const pairs = new Map<string, ZitadelProjectRolesGrant[]>()
  for (const grant of options.grants) {
    const projectId = options.projectIdResolve(grant.projectId)
    const key = JSON.stringify([grant.userId, projectId ?? null, projectId === undefined ? grant.projectId : null])
    const pair = pairs.get(key)
    if (pair === undefined) pairs.set(key, [grant])
    else pair.push(grant)
  }

  const entries: ZitadelProjectRolesPlanEntry[] = []
  for (const grants of pairs.values()) entries.push(...pairEntriesCreate(options, grants))
  entries.sort(
    (left, right) =>
      left.userName.localeCompare(right.userName) ||
      left.sourceUserId.localeCompare(right.sourceUserId) ||
      left.projectName.localeCompare(right.projectName),
  )

  const warnings = entries.flatMap((entry) =>
    entry.outcome === "create" || entry.outcome === "add-role-keys"
      ? entry.addedRoleKeys.filter(zitadelProjectRolesRoleKeyAdminLikeIs).map((roleKey) => ({
          sourceUserId: entry.sourceUserId,
          userName: entry.userName,
          projectName: entry.projectName,
          roleKey,
        }))
      : [],
  )
  return { entries, warnings }
}

function pairEntriesCreate(
  options: ZitadelProjectRolesPlanCreateOptions,
  grants: readonly ZitadelProjectRolesGrant[],
): ZitadelProjectRolesPlanEntry[] {
  const first = grants[0]
  if (first === undefined) return []
  const sourceUser = options.sourceUsers.get(first.userId)
  const sourceProject = options.sourceProjects.get(first.projectId)
  const userId = options.userIdResolve(first.userId)
  const targetUser = userId === undefined ? undefined : options.targetUsers.get(userId)
  const projectId = options.projectIdResolve(first.projectId)
  const project = projectId === undefined ? undefined : options.targetProjects.get(projectId)
  const assignment = project?.assignments.find((candidate) => candidate.userId === targetUser?.id)
  const previousRoleKeys = [...(assignment?.roleKeys ?? [])].sort()

  const entryCreate = (
    entryGrants: readonly ZitadelProjectRolesGrant[],
    fields: Pick<ZitadelProjectRolesPlanEntry, "outcome"> & Partial<ZitadelProjectRolesPlanEntry>,
  ): ZitadelProjectRolesPlanEntry => ({
    sourceUserId: first.userId,
    ...(targetUser === undefined ? {} : { userId: targetUser.id }),
    userName: zitadelProjectRolesTextMask(sourceUser?.name ?? first.userId),
    ...(sourceUser?.email === undefined ? {} : { email: zitadelProjectRolesTextMask(sourceUser.email) }),
    sourceProjectIds: [...new Set(entryGrants.map((grant) => grant.projectId))].sort(),
    ...(project === undefined ? {} : { projectId: project.id }),
    projectName: project?.name ?? sourceProject?.name ?? first.projectId,
    sourceRoleKeys: roleKeysUnion(entryGrants),
    ...(assignment === undefined ? {} : { assignmentId: assignment.id }),
    previousRoleKeys,
    addedRoleKeys: [],
    resultRoleKeys: previousRoleKeys,
    extraRoleKeys: [],
    ...fields,
  })
  const skip = (
    entryGrants: readonly ZitadelProjectRolesGrant[],
    reason: ZitadelProjectRolesSkipReason,
    missingRoleKeys?: readonly string[],
  ) =>
    entryCreate(entryGrants, {
      outcome: "skip",
      reason,
      ...(missingRoleKeys === undefined ? {} : { missingRoleKeys }),
    })

  const entries: ZitadelProjectRolesPlanEntry[] = []
  const inactive = grants.filter((grant) => !grant.active)
  if (inactive.length > 0) entries.push(skip(inactive, "inactive-grant"))
  let usable = grants.filter((grant) => grant.active)
  if (usable.length === 0) return entries

  if (sourceUser?.machine === true) return [...entries, skip(usable, "machine-account")]
  if (targetUser === undefined) return [...entries, skip(usable, "user-missing")]
  const inactiveSource = usable.filter((grant) => options.sourceProjects.get(grant.projectId)?.active !== true)
  if (inactiveSource.length > 0) entries.push(skip(inactiveSource, "source-project-inactive"))
  usable = usable.filter((grant) => !inactiveSource.includes(grant))
  if (usable.length === 0) return entries
  if (project === undefined) return [...entries, skip(usable, "project-missing")]
  if (!project.active) return [...entries, skip(usable, "project-inactive")]

  // Reports mask email addresses and the journal keeps exact keys, so keys that look like one are never written.
  const emailKeyIncluded = (roleKeys: readonly string[]) =>
    roleKeys.some((key) => zitadelProjectRolesTextMask(key) !== key)
  const withEmailKey = usable.filter((grant) => emailKeyIncluded(grant.roleKeys))
  if (withEmailKey.length > 0) entries.push(skip(withEmailKey, "role-key-email"))
  usable = usable.filter((grant) => !withEmailKey.includes(grant))
  if (usable.length === 0) return entries

  const defined = new Set(project.roleKeys)
  const complete = usable.filter((grant) => grant.roleKeys.every((key) => defined.has(key)))
  const incomplete = usable.filter((grant) => !complete.includes(grant))
  if (incomplete.length > 0)
    entries.push(
      skip(
        incomplete,
        "role-key-missing",
        roleKeysUnion(incomplete).filter((key) => !defined.has(key)),
      ),
    )
  if (complete.length === 0) return entries

  const sourceRoleKeys = roleKeysUnion(complete)
  const addedRoleKeys = sourceRoleKeys.filter((key) => !previousRoleKeys.includes(key))
  const resultRoleKeys = [...previousRoleKeys, ...addedRoleKeys].sort()
  const extraRoleKeys = previousRoleKeys.filter((key) => !sourceRoleKeys.includes(key))
  if (assignment !== undefined && addedRoleKeys.length === 0)
    return [...entries, entryCreate(complete, { outcome: "present", extraRoleKeys })]
  // Authworks refuses an update that still contains a key the project no longer defines.
  const stale = previousRoleKeys.filter((key) => !defined.has(key))
  if (stale.length > 0) return [...entries, skip(complete, "role-key-missing", stale)]
  // An update sends and journals the existing keys too.
  if (emailKeyIncluded(previousRoleKeys)) return [...entries, skip(complete, "role-key-email")]
  return [
    ...entries,
    entryCreate(complete, {
      outcome: assignment === undefined ? "create" : "add-role-keys",
      addedRoleKeys,
      resultRoleKeys,
      extraRoleKeys,
    }),
  ]
}

function roleKeysUnion(grants: readonly ZitadelProjectRolesGrant[]): string[] {
  return [...new Set(grants.flatMap((grant) => grant.roleKeys))].sort()
}
