import { expect, test } from "bun:test"
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serverApplicationCreate } from "../../../compositions/serverApplicationCreate.js"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { storageDatabaseOpen } from "../../../platform/storage/storageDatabaseOpen.js"
import { organizationCreate } from "../../organizations/actions/organizationCreate.js"
import { projectCreate } from "../../projects/actions/projectCreate.js"
import { projectLifecycleSet } from "../../projects/actions/projectLifecycleSet.js"
import { projectRoleCreate } from "../../projects/actions/projectRoleCreate.js"
import { projectUserAssignmentCreate } from "../../projects/actions/projectUserAssignmentCreate.js"
import { projectUserAssignmentUpdate } from "../../projects/actions/projectUserAssignmentUpdate.js"
import { realmAdministratorGrant } from "../../realms/actions/realmAdministratorGrant.js"
import { realmCreate } from "../../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { sessionIssue } from "../../sessions/actions/sessionIssue.js"
import { userCreate } from "../../users/actions/userCreate.js"
import { userLifecycleSet } from "../../users/actions/userLifecycleSet.js"
import type { ZitadelProjectRolesSourceClient } from "../client/zitadelProjectRolesSourceClientCreate.js"
import { zitadelProjectRolesTargetClientCreate } from "../client/zitadelProjectRolesTargetClientCreate.js"
import type { ZitadelProjectRolesGrant } from "../domain/zitadelProjectRolesPlanCreate.js"
import type { ZitadelProjectRolesMapping } from "../public/zitadelProjectRolesMappingSchema.js"
import { zitadelProjectRolesRun } from "./zitadelProjectRolesRun.js"

const domain = "project-roles.example.com"
const system = realmSystemContextCreate()
const noMapping: ZitadelProjectRolesMapping = { projects: {}, users: {} }

function unwrap<T>(result: { success: true; data: T } | { success: false; errorMessage: string }): T {
  if (!result.success) throw new Error(result.errorMessage)
  return result.data
}

async function fixtureRun(operation: (fixture: Awaited<ReturnType<typeof fixtureCreate>>) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-project-roles-"))
  const fixture = await fixtureCreate(directory)
  try {
    await operation(fixture)
  } finally {
    fixture.app.stop()
    fixture.database.close()
    await rm(directory, { force: true, recursive: true })
  }
}

async function fixtureCreate(directory: string) {
  const databasePath = join(directory, "authworks.sqlite")
  const app = unwrap(serverApplicationCreate({ databasePath, publicOrigin: `https://${domain}` }))
  const database = unwrap(storageDatabaseOpen(databasePath))
  const realmId = unwrap(realmCreate({ context: system, database, input: { domain, name: "Roles" } })).realm.id
  const userAdd = (userName: string) => {
    const userId = unwrap(
      userCreate({
        context: system,
        database,
        input: { email: `${userName}@example.com`, profile: { displayName: `Name ${userName}` }, userName },
        realmId,
      }),
    ).user.id
    unwrap(userLifecycleSet({ context: system, database, input: { state: "active" }, realmId, userId }))
    return userId
  }
  const adminId = userAdd("admin")
  unwrap(realmAdministratorGrant({ context: system, database, realmId, userId: adminId }))
  const organizationId = unwrap(
    organizationCreate({ context: system, database, input: { name: "Org", ownerUserId: adminId }, realmId }),
  ).organization.id
  const projectAdd = (name: string, roleKeys: readonly string[]) => {
    const projectId = unwrap(
      projectCreate({
        context: system,
        database,
        input: { authorizationRequired: false, name, organizationId, projectAccessRequired: false },
        realmId,
      }),
    ).project.id
    for (const key of roleKeys)
      unwrap(projectRoleCreate({ context: system, database, input: { displayName: key, key }, projectId, realmId }))
    return projectId
  }
  const tokenFor = (userId: string) =>
    unwrap(
      sessionIssue({
        assurance: "authenticated",
        authenticationMethod: "password",
        database,
        realmId,
        subjectId: userId,
        userId,
      }),
    ).token
  const fetcher = async (input: string | URL | Request, init?: RequestInit) => app.fetch(new Request(input, init))
  const targetCreate = (token: string) =>
    zitadelProjectRolesTargetClientCreate({ baseUrl: `https://${domain}`, fetch: fetcher, realmId, token })
  return {
    adminId,
    app,
    database,
    directory,
    organizationId,
    projectAdd,
    realmId,
    targetCreate,
    tokenFor,
    userAdd,
  }
}

function grantCreate(
  id: string,
  userId: string,
  projectId: string,
  roleKeys: string[],
  active = true,
): ZitadelProjectRolesGrant {
  return { id, userId, projectId, roleKeys, active }
}

function sourceCreate(grants: readonly ZitadelProjectRolesGrant[], machineIds: readonly string[] = []) {
  const projectIds = [...new Set(grants.map((grant) => grant.projectId))]
  const known = new Set([...projectIds, "source-app", "source-inactive", "source-gone"])
  const source: ZitadelProjectRolesSourceClient = {
    organizationIdsList: async () => resultCreate(["source-org"]),
    projectsList: async (ids) =>
      resultCreate(
        ids
          .filter((id) => known.has(id))
          .map((id) => ({
            id,
            name: id === "source-gone" ? "Suggested Project" : `Project ${id}`,
            active: id !== "source-inactive",
          })),
      ),
    userGrantsList: async () => resultCreate([...grants]),
    usersList: async (userIds) =>
      resultCreate(
        userIds.map((id) => ({
          id,
          name: id === "source-stranger" ? "Name bob" : `Source ${id}`,
          email: `${id}@source.example.com`,
          machine: machineIds.includes(id),
        })),
      ),
  }
  return source
}

function scenarioCreate(fixture: Awaited<ReturnType<typeof fixtureCreate>>) {
  const alice = fixture.userAdd("alice")
  const bob = fixture.userAdd("bob")
  const app = fixture.projectAdd("App", ["viewer", "editor", "admin"])
  const other = fixture.projectAdd("Other", ["viewer"])
  const parked = fixture.projectAdd("Parked", ["viewer"])
  fixture.projectAdd("Suggested Project", ["viewer"])
  unwrap(
    projectLifecycleSet({
      context: system,
      database: fixture.database,
      input: { status: "inactive" },
      projectId: parked,
      realmId: fixture.realmId,
    }),
  )
  const assignmentAdd = (userId: string, projectId: string, roleKeys: string[]) =>
    unwrap(
      projectUserAssignmentCreate({
        context: system,
        database: fixture.database,
        input: { roleKeys, userId },
        projectId,
        realmId: fixture.realmId,
      }),
    ).assignment.id
  const bobApp = assignmentAdd(bob, app, ["viewer"])
  assignmentAdd(bob, other, ["viewer"])
  // bob has the same ID in both systems; alice's IDs differ and are mapped.
  const grants = [
    grantCreate("1", "source-alice", "source-app", ["admin"]),
    grantCreate("2", "source-alice", "source-app", ["viewer"]),
    grantCreate("3", "source-alice", "source-app", ["unknown"]),
    grantCreate("4", bob, "source-app", ["editor"]),
    grantCreate("5", bob, other, ["viewer"]),
    grantCreate("6", "source-alice", "source-inactive", ["viewer"]),
    grantCreate("7", "source-alice", parked, ["viewer"]),
    grantCreate("8", "source-alice", "source-gone", ["viewer"]),
    grantCreate("9", "source-stranger", "source-app", ["viewer"]),
    grantCreate("10", "source-machine", "source-app", ["viewer"]),
    grantCreate("11", "source-alice", other, ["viewer"], false),
  ]
  const mapping: ZitadelProjectRolesMapping = {
    projects: { "source-app": app, "source-inactive": app },
    users: { "source-alice": alice },
  }
  return { alice, app, bob, bobApp, grants, mapping, other, source: sourceCreate(grants, ["source-machine"]) }
}

function assignmentsRead(fixture: Awaited<ReturnType<typeof fixtureCreate>>) {
  return fixture.database.sqlite
    .query("select user_id, project_id, role_keys, version from project_user_assignments order by user_id, project_id")
    .all() as { user_id: string; project_id: string; role_keys: string; version: number }[]
}

test("the preview reports every outcome and writes nothing", async () => {
  await fixtureRun(async (fixture) => {
    const scenario = scenarioCreate(fixture)
    const before = assignmentsRead(fixture)
    const token = fixture.tokenFor(fixture.adminId)
    const report = unwrap(
      await zitadelProjectRolesRun({
        mapping: scenario.mapping,
        realmId: fixture.realmId,
        source: scenario.source,
        target: fixture.targetCreate(token),
      }),
    )
    expect(report.mode).toBe("preview")
    expect(report.counts).toEqual({ create: 1, "add-role-keys": 1, present: 1, skip: 7 })
    expect(report.entries.flatMap((entry) => entry.reason ?? []).sort()).toEqual([
      "inactive-grant",
      "machine-account",
      "project-inactive",
      "project-missing",
      "role-key-missing",
      "source-project-inactive",
      "user-missing",
    ])
    const create = report.entries.find((entry) => entry.outcome === "create")
    expect(create).toMatchObject({ userId: scenario.alice, addedRoleKeys: ["admin", "viewer"] })
    expect(report.entries.find((entry) => entry.outcome === "add-role-keys")).toMatchObject({
      assignmentId: scenario.bobApp,
      previousRoleKeys: ["viewer"],
      addedRoleKeys: ["editor"],
      resultRoleKeys: ["editor", "viewer"],
      extraRoleKeys: ["viewer"],
    })
    expect(report.entries.find((entry) => entry.reason === "role-key-missing")?.missingRoleKeys).toEqual(["unknown"])
    expect(report.adminRoleWarnings.map((warning) => warning.roleKey)).toEqual(["admin"])
    expect(report.suggestions.users[0]?.candidates.map((candidate) => candidate.userId)).toEqual([scenario.bob])
    expect(report.suggestions.projects[0]?.candidates.map((candidate) => candidate.name)).toEqual(["Suggested Project"])
    const output = JSON.stringify(report)
    expect(output).not.toContain(token)
    expect(output).not.toContain("source-alice@source.example.com")
    expect(output).not.toContain("bob@example.com")
    expect(assignmentsRead(fixture)).toEqual(before)
  })
})

test("apply adds assignments and role keys, journals them, and a second run changes nothing", async () => {
  await fixtureRun(async (fixture) => {
    const scenario = scenarioCreate(fixture)
    const token = fixture.tokenFor(fixture.adminId)
    const options = {
      mapping: scenario.mapping,
      realmId: fixture.realmId,
      source: scenario.source,
      target: fixture.targetCreate(token),
    }
    const journalPath = join(fixture.directory, "journal.jsonl")
    const report = unwrap(await zitadelProjectRolesRun({ ...options, apply: { journalPath } }))
    expect(report).toMatchObject({ mode: "apply", applied: 2, notApplied: 0 })
    const rows = assignmentsRead(fixture)
    expect(rows.find((row) => row.user_id === scenario.alice && row.project_id === scenario.app)?.role_keys).toBe(
      '["admin","viewer"]',
    )
    expect(rows.find((row) => row.user_id === scenario.bob && row.project_id === scenario.app)?.role_keys).toBe(
      '["editor","viewer"]',
    )
    expect(rows).toHaveLength(3)

    const journal = await readFile(journalPath, "utf8")
    expect((await stat(journalPath)).mode & 0o777).toBe(0o600)
    expect(journal).not.toContain(token)
    expect(journal).not.toContain("@")
    const done = journal
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
      .filter((line) => line.type === "done")
    expect(done).toHaveLength(2)
    expect(done.find((line) => line.action === "add-role-keys")).toMatchObject({
      assignmentId: scenario.bobApp,
      previousRoleKeys: ["viewer"],
      roleKeys: ["editor", "viewer"],
    })
    expect(done.every((line) => typeof line.assignmentId === "string")).toBe(true)

    const overwrite = await zitadelProjectRolesRun({ ...options, apply: { journalPath } })
    expect(overwrite.success).toBe(false)
    expect(await readFile(journalPath, "utf8")).toBe(journal)

    const second = unwrap(
      await zitadelProjectRolesRun({ ...options, apply: { journalPath: join(fixture.directory, "second.jsonl") } }),
    )
    expect(second).toMatchObject({ applied: 0, notApplied: 0 })
    expect(second.counts).toMatchObject({ create: 0, "add-role-keys": 0, present: 3 })
    expect(assignmentsRead(fixture)).toEqual(rows)
  })
})

test("the selection limits the plan and reports selected IDs without grants", async () => {
  await fixtureRun(async (fixture) => {
    const scenario = scenarioCreate(fixture)
    const report = unwrap(
      await zitadelProjectRolesRun({
        mapping: scenario.mapping,
        realmId: fixture.realmId,
        source: scenario.source,
        sourceProjectIds: ["source-app"],
        sourceUserIds: [scenario.bob, "source-nobody"],
        target: fixture.targetCreate(fixture.tokenFor(fixture.adminId)),
      }),
    )
    expect(report.entries.map((entry) => entry.outcome)).toEqual(["add-role-keys"])
    expect(report.selectionWithoutGrants).toEqual({ sourceUserIds: ["source-nobody"], sourceProjectIds: [] })
  })
})

test("an assignment changed after planning stops the apply run", async () => {
  await fixtureRun(async (fixture) => {
    const scenario = scenarioCreate(fixture)
    const target = fixture.targetCreate(fixture.tokenFor(fixture.adminId))
    let reads = 0
    const report = unwrap(
      await zitadelProjectRolesRun({
        apply: { journalPath: join(fixture.directory, "journal.jsonl") },
        mapping: scenario.mapping,
        realmId: fixture.realmId,
        source: scenario.source,
        sourceProjectIds: ["source-app"],
        target: {
          ...target,
          assignmentsList: async (projectId) => {
            const result = await target.assignmentsList(projectId)
            if (++reads === 1 || !result.success) return result
            return resultCreate([{ ...result.data[0]!, userId: scenario.alice, id: "changed" }])
          },
        },
      }),
    )
    expect(report.applied).toBe(0)
    expect(report.notApplied).toBe(2)
    expect(report).toHaveProperty("failure")
    expect(assignmentsRead(fixture)).toHaveLength(2)
  })
})

test("invalid mappings are refused", async () => {
  await fixtureRun(async (fixture) => {
    const scenario = scenarioCreate(fixture)
    const target = fixture.targetCreate(fixture.tokenFor(fixture.adminId))
    const unknownId = "01900000-0000-7000-8000-000000000000"
    const mappings: ZitadelProjectRolesMapping[] = [
      { projects: { "source-app": unknownId }, users: {} },
      { projects: { "source-typo": scenario.app }, users: {} },
      { projects: {}, users: { "source-alice": unknownId } },
      { projects: {}, users: { "source-alice": scenario.alice, "source-stranger": scenario.alice } },
      // bob is matched by his own ID, so nobody else may be mapped to him
      { projects: {}, users: { "source-alice": scenario.bob } },
    ]
    for (const mapping of mappings) {
      const result = await zitadelProjectRolesRun({
        mapping,
        realmId: fixture.realmId,
        source: scenario.source,
        target,
      })
      expect(result).toMatchObject({ success: false, code: "zitadel-migration.mapping-invalid" })
    }
  })
})

test("a session without administrator permission fails without writing", async () => {
  await fixtureRun(async (fixture) => {
    const scenario = scenarioCreate(fixture)
    const before = assignmentsRead(fixture)
    const token = fixture.tokenFor(scenario.alice)
    const journalPath = join(fixture.directory, "journal.jsonl")
    const result = await zitadelProjectRolesRun({
      apply: { journalPath },
      mapping: scenario.mapping,
      realmId: fixture.realmId,
      source: scenario.source,
      target: fixture.targetCreate(token),
    })
    expect(result.success).toBe(false)
    expect(JSON.stringify(result)).not.toContain(token)
    expect(assignmentsRead(fixture)).toEqual(before)
    await writeFile(journalPath, "", { flag: "wx" })
  })
})

test("a role list changed by an administrator between the last read and the write is not overwritten", async () => {
  await fixtureRun(async (fixture) => {
    const scenario = scenarioCreate(fixture)
    const target = fixture.targetCreate(fixture.tokenFor(fixture.adminId))
    const report = unwrap(
      await zitadelProjectRolesRun({
        apply: { journalPath: join(fixture.directory, "journal.jsonl") },
        mapping: scenario.mapping,
        realmId: fixture.realmId,
        source: scenario.source,
        sourceProjectIds: ["source-app"],
        sourceUserIds: [scenario.bob],
        target: {
          ...target,
          assignmentUpdate: async (...args) => {
            // The administrator revokes "viewer" and grants "admin" just before the command writes.
            unwrap(
              projectUserAssignmentUpdate({
                assignmentId: scenario.bobApp,
                context: system,
                database: fixture.database,
                input: { roleKeys: ["admin"] },
                projectId: scenario.app,
                realmId: fixture.realmId,
              }),
            )
            return target.assignmentUpdate(...args)
          },
        },
      }),
    )
    expect(report).toMatchObject({ applied: 0, notApplied: 1 })
    expect(report).toHaveProperty("failure")
    const row = assignmentsRead(fixture).find((row) => row.user_id === scenario.bob && row.project_id === scenario.app)
    expect(row?.role_keys).toBe('["admin"]')
  })
})

test("an assignment created in parallel ends in a conflict and is not overwritten", async () => {
  await fixtureRun(async (fixture) => {
    const scenario = scenarioCreate(fixture)
    const target = fixture.targetCreate(fixture.tokenFor(fixture.adminId))
    const report = unwrap(
      await zitadelProjectRolesRun({
        apply: { journalPath: join(fixture.directory, "journal.jsonl") },
        mapping: scenario.mapping,
        realmId: fixture.realmId,
        source: scenario.source,
        sourceProjectIds: ["source-app"],
        sourceUserIds: ["source-alice"],
        target: {
          ...target,
          assignmentCreate: async (projectId, userId, roleKeys) => {
            unwrap(await target.assignmentCreate(projectId, userId, ["editor"]))
            return target.assignmentCreate(projectId, userId, roleKeys)
          },
        },
      }),
    )
    expect(report).toMatchObject({ applied: 0, notApplied: 1 })
    expect(report).toHaveProperty("failure.message", expect.stringContaining("already assigned"))
    const row = assignmentsRead(fixture).find((row) => row.user_id === scenario.alice)
    expect(row?.role_keys).toBe('["editor"]')
  })
})

test("email addresses are masked in every report string and error, and email role keys are never written", async () => {
  await fixtureRun(async (fixture) => {
    const alice = fixture.userAdd("alice")
    const bob = fixture.userAdd("bob")
    const app = fixture.projectAdd("App of owner@secret.example.com", ["viewer", "lead@secret.example.com"])
    fixture.projectAdd("Gone by gone@secret.example.com", ["viewer"])
    unwrap(
      projectUserAssignmentCreate({
        context: system,
        database: fixture.database,
        input: { roleKeys: ["lead@secret.example.com"], userId: bob },
        projectId: app,
        realmId: fixture.realmId,
      }),
    )
    const source: ZitadelProjectRolesSourceClient = {
      ...sourceCreate([
        grantCreate("1", alice, app, ["viewer"]),
        grantCreate("2", alice, app, ["lead@secret.example.com"]),
        grantCreate("3", bob, app, ["viewer"]),
        grantCreate("4", alice, "source-gone", ["viewer"]),
      ]),
      projectsList: async (ids) =>
        resultCreate(
          ids.map((id) => ({
            id,
            name: id === app ? "Source of owner@secret.example.com" : "Gone by gone@secret.example.com",
            active: true,
          })),
        ),
    }
    const target = fixture.targetCreate(fixture.tokenFor(fixture.adminId))
    const journalPath = join(fixture.directory, "journal.jsonl")
    const report = unwrap(
      await zitadelProjectRolesRun({
        apply: { journalPath },
        mapping: noMapping,
        realmId: fixture.realmId,
        source,
        target,
      }),
    )
    expect(JSON.stringify(report)).not.toContain("@secret.example.com")
    expect(report.entries.filter((entry) => entry.reason === "role-key-email")).toHaveLength(2)
    expect(report).toMatchObject({ applied: 1, notApplied: 0 })
    expect(assignmentsRead(fixture).find((row) => row.user_id === alice)?.role_keys).toBe('["viewer"]')
    expect(await readFile(journalPath, "utf8")).not.toContain("@")

    const serverError = resultErrorCodedCreate("test", "Refused for eve@secret.example.com", "projects.forbidden")
    const read = await zitadelProjectRolesRun({
      mapping: noMapping,
      realmId: fixture.realmId,
      source,
      target: { ...target, usersList: async () => serverError },
    })
    const mapped = await zitadelProjectRolesRun({
      mapping: { projects: { "typo@secret.example.com": app }, users: {} },
      realmId: fixture.realmId,
      source: { ...source, projectsList: async () => resultCreate([{ id: app, name: "App", active: true }]) },
      sourceProjectIds: [app],
      target,
    })
    for (const result of [read, mapped]) {
      expect(result.success).toBe(false)
      expect(JSON.stringify(result)).not.toContain("@secret.example.com")
    }
  })
})

test("role keys with unusual or adjacent email addresses are never written, reported or journaled", async () => {
  await fixtureRun(async (fixture) => {
    const keys = ["synthetic'@example.invalid", "first@example.invalid,second@example.invalid"]
    const alice = fixture.userAdd("alice")
    const app = fixture.projectAdd("App", ["viewer", ...keys])
    const journalPath = join(fixture.directory, "journal.jsonl")
    const report = unwrap(
      await zitadelProjectRolesRun({
        apply: { journalPath },
        mapping: noMapping,
        realmId: fixture.realmId,
        source: sourceCreate([
          grantCreate("1", alice, app, ["viewer"]),
          ...keys.map((key, index) => grantCreate(`email-${index}`, alice, app, [key])),
        ]),
        target: fixture.targetCreate(fixture.tokenFor(fixture.adminId)),
      }),
    )
    expect(report).toMatchObject({ applied: 1, notApplied: 0 })
    expect(report.entries.filter((entry) => entry.reason === "role-key-email")).toHaveLength(1)
    expect(JSON.stringify(report)).not.toContain("example.invalid")
    expect(await readFile(journalPath, "utf8")).not.toContain("@")
    expect(assignmentsRead(fixture).find((row) => row.user_id === alice)?.role_keys).toBe('["viewer"]')
  })
})

test("several source projects mapped to one project are reported as a merge", async () => {
  await fixtureRun(async (fixture) => {
    const scenario = scenarioCreate(fixture)
    const report = unwrap(
      await zitadelProjectRolesRun({
        mapping: scenario.mapping,
        realmId: fixture.realmId,
        source: scenario.source,
        target: fixture.targetCreate(fixture.tokenFor(fixture.adminId)),
      }),
    )
    expect(report.projectMergeWarnings).toMatchObject([
      {
        projectId: scenario.app,
        sourceProjects: [{ sourceProjectId: "source-app" }, { sourceProjectId: "source-inactive" }],
      },
    ])
  })
})
