import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type StorageDatabase, storageDatabaseOpen } from "../../../platform/storage/storageDatabaseOpen.js"
import { organizationCreate } from "../../organizations/actions/organizationCreate.js"
import { organizationLoginPolicySet } from "../../organizations/actions/organizationLoginPolicySet.js"
import { organizationMembershipRemove } from "../../organizations/actions/organizationMembershipRemove.js"
import { realmCreate } from "../../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { zitadelMigrationImport } from "./zitadelMigrationImport.js"

const homeId = "300000000000000001"
const unknownId = "380716752838852623"

async function withRealm(operation: (database: StorageDatabase, realmId: string) => unknown) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-import-home-"))
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"))
  if (!opened.success) throw new Error(opened.errorMessage)
  try {
    const realm = realmCreate({
      context: realmSystemContextCreate(),
      database: opened.data,
      input: { domain: "import-home.example.com", name: "Import" },
    })
    if (!realm.success) throw new Error(realm.errorMessage)
    await operation(opened.data, realm.data.realm.id)
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

function userCreate(id: string, extra: Record<string, unknown> = {}) {
  return {
    createdAt: 1,
    deletedAt: null,
    email: `user-${id}@example.com`,
    emailVerified: true,
    emailVerifiedAt: 1,
    homeOrganizationId: homeId,
    id,
    profile: {
      displayName: null,
      firstName: null,
      gender: null,
      lastName: null,
      nickName: null,
      preferredLanguage: null,
    },
    state: "active",
    updatedAt: 1,
    userName: `user-${id}`,
    ...extra,
  }
}

function snapshotCreate(input: {
  users?: readonly Record<string, unknown>[]
  organizations?: readonly string[]
  managers?: readonly { organizationId: string; userId: string; role: string }[]
}) {
  const users = input.users ?? [userCreate("1")]
  const organizations = (input.organizations ?? [homeId]).map((id) => ({
    createdAt: 1,
    id,
    name: `Organization ${id}`,
    status: "active",
    updatedAt: 1,
  }))
  const organizationMemberships = (input.managers ?? []).map((manager) => ({
    createdAt: 1,
    id: `zitadel-membership-${manager.organizationId}-${manager.userId}`,
    organizationId: manager.organizationId,
    roles: [manager.role],
    updatedAt: 1,
    userId: manager.userId,
  }))
  const collections = {
    domains: [],
    externalIdentityLinks: [],
    identityProviders: [],
    loginPolicies: [],
    machineUsers: [],
    oidcApplications: [],
    organizationMemberships,
    organizations,
    projectGrants: [],
    projectRoles: [],
    projects: [],
    users,
  }
  return {
    ...collections,
    completeness: Object.fromEntries(
      Object.entries(collections).map(([name, items]) => [name, { complete: true, count: items.length }]),
    ),
    exportedAt: 1,
    sourceInstance: "https://auth.contentoren.de",
    unsupported: [],
    version: 2,
  }
}

function imported(
  database: StorageDatabase,
  realmId: string,
  snapshot: unknown,
  extra: { authoritative?: boolean; dryRun?: boolean; organizationMapping?: Record<string, string> } = {},
) {
  const result = zitadelMigrationImport({ database, realmId, snapshot, ...extra })
  if (!result.success) throw new Error(result.errorMessage)
  return result.data
}

function memberships(database: StorageDatabase) {
  return database.sqlite
    .query(
      "SELECT m.id, m.organization_id AS organizationId, m.roles, u.user_name AS userName FROM organization_memberships m JOIN users u ON u.id = m.user_id ORDER BY u.user_name",
    )
    .all() as { id: string; organizationId: string; roles: string; userName: string }[]
}

function organizationId(database: StorageDatabase) {
  return (database.sqlite.query("SELECT id FROM organizations").get() as { id: string }).id
}

function nativeOrganizationCreate(database: StorageDatabase, realmId: string, name: string) {
  const created = organizationCreate({ context: realmSystemContextCreate(), database, input: { name }, realmId })
  if (!created.success) throw new Error(created.errorMessage)
  return created.data.organization.id
}

test("a newly imported user becomes a member of the home organization when registration is open", async () => {
  await withRealm((database, realmId) => {
    const report = imported(database, realmId, snapshotCreate({}))
    expect(memberships(database)).toMatchObject([
      { organizationId: organizationId(database), roles: '["member"]', userName: "user-1" },
    ])
    expect(report.homeOrganizationMemberships).toMatchObject({ granted: 1, unmatched: [] })
    expect(
      database.sqlite.query("SELECT COUNT(*) AS n FROM events WHERE aggregate_type = 'organization_membership'").get(),
    ).toEqual({ n: 1 })
    expect(
      database.sqlite
        .query(
          "SELECT source_id FROM zitadel_migration_source_records WHERE entity_type = 'organizationHomeMembership'",
        )
        .all(),
    ).toEqual([{ source_id: "1" }])
  })
})

test("closed registration of the organization or the realm grants no membership", async () => {
  for (const scope of ["organization", "realm"] as const) {
    await withRealm((database, realmId) => {
      const id = nativeOrganizationCreate(database, realmId, "Closed")
      const closed = organizationLoginPolicySet({
        context: realmSystemContextCreate(),
        database,
        input: { allowRegistration: false },
        realmId,
        ...(scope === "organization" ? { organizationId: id } : {}),
      })
      expect(closed.success).toBe(true)
      const report = imported(
        database,
        realmId,
        snapshotCreate({ organizations: [], users: [userCreate("1", { homeOrganizationId: id })] }),
      )
      expect(report.homeOrganizationMemberships).toMatchObject({ granted: 0, registrationClosed: 1 })
      expect(memberships(database)).toEqual([])
    })
  }
})

test("an older snapshot without home organizations imports without memberships and counts them", async () => {
  await withRealm((database, realmId) => {
    const user = userCreate("1", { homeOrganizationId: undefined })
    delete (user as Record<string, unknown>).homeOrganizationId
    const report = imported(database, realmId, snapshotCreate({ users: [user] }))
    expect(report.counts.users?.created).toBe(1)
    expect(report.homeOrganizationMemberships).toMatchObject({ granted: 0, missingHomeOrganization: 1 })
    expect(memberships(database)).toEqual([])
  })
})

test("an unmatched home organization is reported and never matched by name", async () => {
  await withRealm((database, realmId) => {
    nativeOrganizationCreate(database, realmId, `Organization ${unknownId}`)
    const users = [userCreate("1", { homeOrganizationId: unknownId })]
    const report = imported(database, realmId, snapshotCreate({ organizations: [unknownId], users }))
    expect(report.homeOrganizationMemberships).toMatchObject({
      granted: 0,
      unmatched: [{ organizationId: unknownId, users: 1 }],
    })
    expect(memberships(database)).toEqual([])
  })
})

test("an explicit organization mapping grants home and manager memberships in the existing organization", async () => {
  await withRealm((database, realmId) => {
    const target = nativeOrganizationCreate(database, realmId, `Organization ${unknownId}`)
    const snapshot = snapshotCreate({
      organizations: [unknownId],
      users: [userCreate("1", { homeOrganizationId: unknownId }), userCreate("2", { homeOrganizationId: unknownId })],
      managers: [{ organizationId: unknownId, userId: "2", role: "ORG_OWNER" }],
    })
    const report = imported(database, realmId, snapshot, { organizationMapping: { [unknownId]: target } })
    expect(report.homeOrganizationMemberships).toMatchObject({ granted: 1, unmatched: [] })
    expect(memberships(database)).toMatchObject([
      { organizationId: target, roles: '["member"]', userName: "user-1" },
      { organizationId: target, roles: '["owner"]', userName: "user-2" },
    ])
  })
})

test("an organization mapping to a missing target, or an unknown source, imports nothing", async () => {
  await withRealm((database, realmId) => {
    const target = nativeOrganizationCreate(database, realmId, "Target")
    const invalid: Record<string, string>[] = [{ [homeId]: "missing" }, { [unknownId]: target }, { [homeId]: target }]
    for (const organizationMapping of invalid) {
      const result = zitadelMigrationImport({ database, realmId, snapshot: snapshotCreate({}), organizationMapping })
      expect(result).toMatchObject({ success: false })
      expect(database.sqlite.query("SELECT COUNT(*) AS n FROM users").get()).toEqual({ n: 0 })
    }
  })
})

test("a manager role from the snapshot wins over the base membership", async () => {
  await withRealm((database, realmId) => {
    const report = imported(
      database,
      realmId,
      snapshotCreate({ managers: [{ organizationId: homeId, userId: "1", role: "ORG_OWNER" }] }),
    )
    expect(report.homeOrganizationMemberships.granted).toBe(0)
    expect(memberships(database)).toMatchObject([{ roles: '["owner"]' }])
  })
})

test("a user promoted after the first import gets the manager role in place of the base membership", async () => {
  await withRealm((database, realmId) => {
    imported(database, realmId, snapshotCreate({}))
    const [before] = memberships(database)
    const promoted = snapshotCreate({ managers: [{ organizationId: homeId, userId: "1", role: "ORG_OWNER" }] })
    imported(database, realmId, promoted)
    expect(memberships(database)).toMatchObject([{ id: before!.id, roles: '["owner"]' }])
  })
})

test("repeated and authoritative imports keep a granted membership and never restore a removed one", async () => {
  await withRealm((database, realmId) => {
    imported(database, realmId, snapshotCreate({}))
    const again = imported(database, realmId, snapshotCreate({}), { authoritative: true })
    expect(again.homeOrganizationMemberships.granted).toBe(0)
    const [membership] = memberships(database)
    expect(membership).toBeDefined()
    const removed = organizationMembershipRemove({
      context: realmSystemContextCreate(),
      database,
      membershipId: membership!.id,
      organizationId: membership!.organizationId,
      realmId,
    })
    expect(removed.success).toBe(true)
    for (const authoritative of [false, true]) imported(database, realmId, snapshotCreate({}), { authoritative })
    expect(memberships(database)).toEqual([])
  })
})

test("a user who was imported before gets no membership later", async () => {
  await withRealm((database, realmId) => {
    const user = userCreate("1")
    delete (user as Record<string, unknown>).homeOrganizationId
    imported(database, realmId, snapshotCreate({ users: [user] }))
    const report = imported(database, realmId, snapshotCreate({}))
    expect(report.homeOrganizationMemberships).toMatchObject({ granted: 0, missingHomeOrganization: 0 })
    expect(memberships(database)).toEqual([])
  })
})

test("locked and inactive users stay locked and inactive, deleted users get no membership", async () => {
  await withRealm((database, realmId) => {
    const users = [
      userCreate("1", { state: "locked" }),
      userCreate("2", { state: "inactive" }),
      userCreate("3", { state: "deleted", deletedAt: 1 }),
    ]
    const report = imported(database, realmId, snapshotCreate({ users }))
    expect(report.homeOrganizationMemberships).toMatchObject({ granted: 2, deletedUser: 1 })
    expect(database.sqlite.query("SELECT state FROM users ORDER BY user_name").all()).toEqual([
      { state: "locked" },
      { state: "inactive" },
      { state: "deleted" },
    ])
  })
})

test("a dry run shows how many memberships would be granted and writes nothing", async () => {
  await withRealm((database, realmId) => {
    const report = imported(database, realmId, snapshotCreate({}), { dryRun: true })
    expect(report.homeOrganizationMemberships.granted).toBe(1)
    for (const table of ["users", "organizations", "organization_memberships", "zitadel_migration_source_records"])
      expect(database.sqlite.query(`SELECT COUNT(*) AS n FROM ${table}`).get()).toEqual({ n: 0 })
  })
})
