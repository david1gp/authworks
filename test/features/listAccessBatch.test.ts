import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { organizationCreate } from "../../src/features/organizations/actions/organizationCreate.js"
import { organizationList } from "../../src/features/organizations/actions/organizationList.js"
import { organizationMembershipCreate } from "../../src/features/organizations/actions/organizationMembershipCreate.js"
import { projectCreate } from "../../src/features/projects/actions/projectCreate.js"
import { projectGrantCreate } from "../../src/features/projects/actions/projectGrantCreate.js"
import { projectList } from "../../src/features/projects/actions/projectList.js"
import { projectRoleCreate } from "../../src/features/projects/actions/projectRoleCreate.js"
import { projectUserAssignmentCreate } from "../../src/features/projects/actions/projectUserAssignmentCreate.js"
import { realmAdministratorGrant } from "../../src/features/realms/actions/realmAdministratorGrant.js"
import { realmCreate } from "../../src/features/realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../src/features/realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../src/features/realms/domain/realmTenantContextCreate.js"
import { teamCreate } from "../../src/features/teams/actions/teamCreate.js"
import { teamList } from "../../src/features/teams/actions/teamList.js"
import { userCreate } from "../../src/features/users/actions/userCreate.js"
import { userDelete } from "../../src/features/users/actions/userDelete.js"
import { userLifecycleSet } from "../../src/features/users/actions/userLifecycleSet.js"
import type { StorageDatabase } from "../../src/platform/storage/storageDatabaseOpen.js"
import { storageDatabaseOpen } from "../../src/platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../src/platform/testkit/platformTestkitCreate.js"

// Regression coverage for the batched list paths (organizations, projects, teams). Each actor kind
// (realm admin, organization owner, organization member, non-member) must see exactly the same rows
// and receive the same errors as the per-row authorization they replaced.

async function withDatabase<T>(operation: (database: StorageDatabase) => Promise<T>) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-list-access-batch-"))
  const testkit = platformTestkitCreate()
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), testkit.runtime)
  expect(opened.success).toBe(true)
  if (!opened.success) throw new Error(opened.errorMessage)
  try {
    return await operation(opened.data)
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

function must<T extends { success: boolean }>(result: T): T & { success: true } {
  if (!result.success) throw new Error(JSON.stringify(result))
  return result as T & { success: true }
}

function seedUser(database: StorageDatabase, realmId: string, userName: string): string {
  const created = must(
    userCreate({
      context: realmSystemContextCreate("system"),
      database,
      input: { email: `${userName}@example.com`, profile: { displayName: userName }, userName },
      realmId,
    }),
  )
  must(
    userLifecycleSet({
      context: realmSystemContextCreate("system"),
      database,
      input: { state: "active" },
      realmId,
      userId: created.data.user.id,
    }),
  )
  return created.data.user.id
}

type Fixture = {
  realmId: string
  realmAdminId: string
  ownerAId: string
  memberAId: string
  outsiderId: string
  orgAId: string
  orgBId: string
}

async function seedFixture(database: StorageDatabase): Promise<Fixture> {
  const system = realmSystemContextCreate("system")
  const realmId = must(
    realmCreate({ context: system, database, input: { domain: "list-batch.example.com", name: "list-batch" } }),
  ).data.realm.id
  const realmAdminId = seedUser(database, realmId, "realm-admin")
  const ownerAId = seedUser(database, realmId, "owner-a")
  const memberAId = seedUser(database, realmId, "member-a")
  const extraAId = seedUser(database, realmId, "extra-a")
  const deletedAId = seedUser(database, realmId, "deleted-a")
  const ownerBId = seedUser(database, realmId, "owner-b")
  const memberBId = seedUser(database, realmId, "member-b")
  const outsiderId = seedUser(database, realmId, "outsider")
  must(realmAdministratorGrant({ context: system, database, realmId, userId: realmAdminId }))

  const orgA = must(
    organizationCreate({ context: system, database, input: { name: "Alpha", ownerUserId: ownerAId }, realmId }),
  ).data.organization
  const orgB = must(
    organizationCreate({ context: system, database, input: { name: "Beta", ownerUserId: ownerBId }, realmId }),
  ).data.organization
  must(
    organizationMembershipCreate({
      context: system,
      database,
      input: { roles: ["member"], userId: memberAId },
      organizationId: orgA.id,
      realmId,
    }),
  )
  must(
    organizationMembershipCreate({
      context: system,
      database,
      input: { roles: ["member"], userId: extraAId },
      organizationId: orgA.id,
      realmId,
    }),
  )
  must(
    organizationMembershipCreate({
      context: system,
      database,
      input: { roles: ["member"], userId: deletedAId },
      organizationId: orgA.id,
      realmId,
    }),
  )
  must(
    organizationMembershipCreate({
      context: system,
      database,
      input: { roles: ["member"], userId: memberBId },
      organizationId: orgB.id,
      realmId,
    }),
  )

  const projectA = must(
    projectCreate({
      context: system,
      database,
      input: { authorizationRequired: false, name: "Project A", organizationId: orgA.id, projectAccessRequired: false },
      realmId,
    }),
  ).data.project
  const projectB = must(
    projectCreate({
      context: system,
      database,
      input: { authorizationRequired: false, name: "Project B", organizationId: orgB.id, projectAccessRequired: false },
      realmId,
    }),
  ).data.project
  must(
    projectRoleCreate({
      context: system,
      database,
      input: { displayName: "Reader", key: "reader" },
      projectId: projectA.id,
      realmId,
    }),
  )
  must(
    projectRoleCreate({
      context: system,
      database,
      input: { displayName: "Reader", key: "reader" },
      projectId: projectB.id,
      realmId,
    }),
  )
  must(
    projectGrantCreate({
      context: system,
      database,
      input: { grantedOrganizationId: orgA.id, roleKeys: ["reader"] },
      projectId: projectB.id,
      realmId,
    }),
  )
  must(
    projectUserAssignmentCreate({
      context: system,
      database,
      input: { roleKeys: ["reader"], userId: memberAId },
      projectId: projectB.id,
      realmId,
    }),
  )

  must(
    teamCreate({
      context: system,
      database,
      input: { leaderUserId: ownerAId, name: "Core", slug: "core" },
      organizationId: orgA.id,
      realmId,
    }),
  )
  must(
    teamCreate({
      context: system,
      database,
      input: { leaderUserId: memberAId, name: "Ops", slug: "ops" },
      organizationId: orgA.id,
      realmId,
    }),
  )
  // A deleted org member is never counted as unassigned.
  must(await userDelete({ context: system, database, realmId, userId: deletedAId }))

  return { realmId, realmAdminId, ownerAId, memberAId, outsiderId, orgAId: orgA.id, orgBId: orgB.id }
}

function tenant(fixture: Fixture, userId: string) {
  return realmTenantContextCreate(fixture.realmId, userId)
}

test("organization list rows per actor are unchanged by batched realm-admin resolution", async () => {
  await withDatabase(async (database) => {
    const fixture = await seedFixture(database)
    const names = (userId: string) => {
      const listed = must(organizationList({ context: tenant(fixture, userId), database, realmId: fixture.realmId }))
      return listed.data.items.map((item) => item.name).sort()
    }
    expect(names(fixture.realmAdminId)).toEqual(["Alpha", "Beta"])
    expect(names(fixture.ownerAId)).toEqual(["Alpha"])
    expect(names(fixture.memberAId)).toEqual(["Alpha"])
    expect(names(fixture.outsiderId)).toEqual([])
  })
})

test("project list rows per actor are unchanged by batched authorization", async () => {
  await withDatabase(async (database) => {
    const fixture = await seedFixture(database)
    const names = (userId: string) => {
      const listed = must(projectList({ context: tenant(fixture, userId), database, realmId: fixture.realmId }))
      return listed.data.items.map((item) => item.name).sort()
    }
    expect(names(fixture.realmAdminId)).toEqual(["Project A", "Project B"])
    expect(names(fixture.ownerAId)).toEqual(["Project A", "Project B"])
    expect(names(fixture.memberAId)).toEqual(["Project A", "Project B"])
    expect(names(fixture.outsiderId)).toEqual([])
  })
})

test("team list rows and unassigned counts per actor are unchanged by SQL counting", async () => {
  await withDatabase(async (database) => {
    const fixture = await seedFixture(database)
    const listFor = (userId: string) =>
      teamList({ context: tenant(fixture, userId), database, organizationId: fixture.orgAId, realmId: fixture.realmId })
    const admin = must(
      teamList({
        context: realmSystemContextCreate("system"),
        database,
        organizationId: fixture.orgAId,
        realmId: fixture.realmId,
      }),
    )
    expect(admin.data.unassignedCount).toBe(1)
    expect(admin.data.items.map((team) => [team.name, team.memberCount]).sort()).toEqual([
      ["Core", 1],
      ["Ops", 1],
    ])
    const realmAdmin = must(listFor(fixture.realmAdminId))
    expect(realmAdmin.data.unassignedCount).toBe(1)
    const owner = must(listFor(fixture.ownerAId))
    expect(owner.data.unassignedCount).toBe(1)
    expect(owner.data.items.map((team) => team.name).sort()).toEqual(["Core", "Ops"])
    const member = must(listFor(fixture.memberAId))
    expect(member.data.unassignedCount).toBe(1)
    expect(member.data.items.map((team) => team.name)).toEqual(["Ops"])
    const outsider = listFor(fixture.outsiderId)
    expect(outsider.success).toBe(false)
  })
})
