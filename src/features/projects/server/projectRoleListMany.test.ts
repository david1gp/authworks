import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageDatabaseOpen } from "../../../platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../../platform/testkit/platformTestkitCreate.js"
import { organizationCreate } from "../../organizations/actions/organizationCreate.js"
import { organizationMembershipCreate } from "../../organizations/actions/organizationMembershipCreate.js"
import { realmCreate } from "../../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../realms/domain/realmTenantContextCreate.js"
import { userCreate } from "../../users/actions/userCreate.js"
import { userLifecycleSet } from "../../users/actions/userLifecycleSet.js"
import { projectCreate } from "../actions/projectCreate.js"
import { projectRoleCreate } from "../actions/projectRoleCreate.js"
import { projectRoleList } from "../actions/projectRoleList.js"
import { projectRoleListMany } from "../actions/projectRoleListMany.js"
import { projectServerAppCreate } from "./projectServerAppCreate.js"

async function withDatabase<T>(operation: (database: StorageDatabase) => Promise<T>) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-project-role-many-"))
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

function seedProject(database: StorageDatabase, realmId: string, organizationId: string, name: string, key: string) {
  const system = realmSystemContextCreate()
  const project = projectCreate({
    context: system,
    database,
    input: { authorizationRequired: false, name, organizationId, projectAccessRequired: false },
    realmId,
  })
  expect(project.success).toBe(true)
  if (!project.success) throw new Error(project.errorMessage)
  const role = projectRoleCreate({
    context: system,
    database,
    input: { displayName: `${name} ${key}`, key },
    projectId: project.data.project.id,
    realmId,
  })
  expect(role.success).toBe(true)
  return project.data.project.id
}

test("bulk project role read matches the single read per project and denies like it", async () => {
  await withDatabase(async (database) => {
    const system = realmSystemContextCreate()
    const realm = realmCreate({
      context: system,
      database,
      input: { domain: "project-role-many.example.com", name: "project-role-many.example.com" },
    })
    expect(realm.success).toBe(true)
    if (!realm.success) return
    const realmId = realm.data.realm.id
    const owner = organizationCreate({ context: system, database, input: { name: "Owner" }, realmId })
    expect(owner.success).toBe(true)
    if (!owner.success) return
    const organizationId = owner.data.organization.id
    const first = seedProject(database, realmId, organizationId, "First", "editor")
    const second = seedProject(database, realmId, organizationId, "Second", "viewer")

    const created = userCreate({
      context: system,
      database,
      input: { email: "outsider@example.com", profile: { displayName: "Outsider" }, userName: "outsider" },
      realmId,
    })
    expect(created.success).toBe(true)
    if (!created.success) return
    const activated = userLifecycleSet({
      context: system,
      database,
      input: { state: "active" },
      realmId,
      userId: created.data.user.id,
    })
    expect(activated.success).toBe(true)
    if (!activated.success) return
    const outsider = realmTenantContextCreate(realmId, created.data.user.id)

    const bulk = projectRoleListMany({ context: outsider, database, projectIds: [first, second], realmId })
    const single = projectRoleList({ context: outsider, database, projectId: first, realmId })
    expect(single.success).toBe(false)
    expect(bulk.success).toBe(false)
    if (bulk.success || single.success) return
    expect(bulk.code).toBe(single.code)
    expect(bulk.code).toBe("projects.forbidden")

    const member = userCreate({
      context: system,
      database,
      input: { email: "member@example.com", profile: { displayName: "Member" }, userName: "member" },
      realmId,
    })
    expect(member.success).toBe(true)
    if (!member.success) return
    expect(
      userLifecycleSet({ context: system, database, input: { state: "active" }, realmId, userId: member.data.user.id })
        .success,
    ).toBe(true)
    expect(
      organizationMembershipCreate({
        context: system,
        database,
        input: { roles: ["member"], userId: member.data.user.id },
        organizationId,
        realmId,
      }).success,
    ).toBe(true)
    const memberContext = realmTenantContextCreate(realmId, member.data.user.id)
    const memberSingles = [first, second].map((projectId) =>
      projectRoleList({ context: memberContext, database, projectId, realmId }),
    )
    const memberBulk = projectRoleListMany({
      context: memberContext,
      database,
      projectIds: [first, second],
      realmId,
    })
    expect(memberBulk.success).toBe(memberSingles.every((result) => result.success))
    if (!memberBulk.success) return
    expect(memberBulk.data.items.map((item) => item.projectId)).toEqual([first, second])
    for (const [index, item] of memberBulk.data.items.entries()) {
      const single = memberSingles[index]
      if (single?.success !== true) throw new Error("expected the single read to succeed")
      expect(item.items).toEqual(single.data.items)
    }
  })
})

test("the bulk project role route returns every requested project in one response", async () => {
  await withDatabase(async (database) => {
    const system = realmSystemContextCreate()
    const domain = "project-role-many-route.example.com"
    const realm = realmCreate({ context: system, database, input: { domain, name: domain } })
    expect(realm.success).toBe(true)
    if (!realm.success) return
    const realmId = realm.data.realm.id
    const owner = organizationCreate({ context: system, database, input: { name: "Owner" }, realmId })
    expect(owner.success).toBe(true)
    if (!owner.success) return
    const first = seedProject(database, realmId, owner.data.organization.id, "First", "editor")
    const second = seedProject(database, realmId, owner.data.organization.id, "Second", "viewer")

    const systemToken = "project-role-many-secret"
    const app = projectServerAppCreate({ database, publicOrigin: `https://${domain}`, systemSecret: systemToken })
    const headers = { authorization: `Bearer ${systemToken}` }
    const response = await app.request(
      `https://${domain}/system/realms/${realmId}/projects/roles?projectIds=${first},${second}&pageSize=100`,
      { headers },
    )
    expect(response.status).toBe(200)
    const body = (await response.json()) as { items: { projectId: string; items: { key: string }[] }[] }
    expect(body.items.map((item) => [item.projectId, item.items.map((role) => role.key)])).toEqual([
      [first, ["editor"]],
      [second, ["viewer"]],
    ])

    const missing = await app.request(`https://${domain}/system/realms/${realmId}/projects/roles`, { headers })
    expect(missing.status).toBe(400)
    const malformed = await app.request(
      `https://${domain}/system/realms/${realmId}/projects/roles?projectIds=not-an-id`,
      { headers },
    )
    expect(malformed.status).toBe(400)
  })
})
