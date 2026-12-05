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
import { sessionIssue } from "../../sessions/actions/sessionIssue.js"
import { userCreate } from "../../users/actions/userCreate.js"
import { userLifecycleSet } from "../../users/actions/userLifecycleSet.js"
import { projectCreate } from "../actions/projectCreate.js"
import { projectLifecycleSet } from "../actions/projectLifecycleSet.js"
import { projectRoleCreate } from "../actions/projectRoleCreate.js"
import { projectServerAppCreate } from "./projectServerAppCreate.js"

async function withDatabase<T>(operation: (database: StorageDatabase, testkit: PlatformTestkit) => Promise<T>) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-project-list-roles-"))
  const testkit = platformTestkitCreate()
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), testkit.runtime)
  expect(opened.success).toBe(true)
  if (!opened.success) throw new Error(opened.errorMessage)
  try {
    return await operation(opened.data, testkit)
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

type PlatformTestkit = ReturnType<typeof platformTestkitCreate>

type RouteItem = { id: string; roles?: { id: string; key: string }[]; rolesNextPageToken?: string }

test("project list include=roles carries each caller's standalone role read and nothing without the flag", async () => {
  await withDatabase(async (database, testkit) => {
    const system = realmSystemContextCreate()
    const domain = "project-list-roles.example.com"
    const realm = realmCreate({ context: system, database, input: { domain, name: domain } })
    expect(realm.success).toBe(true)
    if (!realm.success) throw new Error(realm.errorMessage)
    const realmId = realm.data.realm.id
    const createUser = (userName: string) => {
      const created = userCreate({
        context: system,
        database,
        input: { email: `${userName}@example.com`, profile: { displayName: userName }, userName },
        realmId,
      })
      expect(created.success).toBe(true)
      if (!created.success) throw new Error(created.errorMessage)
      expect(
        userLifecycleSet({
          context: system,
          database,
          input: { state: "active" },
          realmId,
          userId: created.data.user.id,
        }).success,
      ).toBe(true)
      return created.data.user.id
    }
    const ownerId = createUser("list-owner")
    const memberId = createUser("list-member")
    const outsiderId = createUser("list-outsider")
    const organization = organizationCreate({
      context: system,
      database,
      input: { name: "Owner", ownerUserId: ownerId },
      realmId,
    })
    expect(organization.success).toBe(true)
    if (!organization.success) throw new Error(organization.errorMessage)
    const organizationId = organization.data.organization.id
    expect(
      organizationMembershipCreate({
        context: realmTenantContextCreate(realmId, ownerId),
        database,
        input: { roles: ["member"], userId: memberId },
        organizationId,
        realmId,
      }).success,
    ).toBe(true)

    const project = projectCreate({
      context: realmTenantContextCreate(realmId, ownerId),
      database,
      input: { authorizationRequired: false, name: "Listed", organizationId, projectAccessRequired: false },
      realmId,
    })
    expect(project.success).toBe(true)
    if (!project.success) throw new Error(project.errorMessage)
    const projectId = project.data.project.id
    // More roles than one page, so the first page and its continuation token are both exercised.
    for (let index = 0; index < 101; index += 1) {
      // The test runtime's ids vary by clock and random byte; advancing the clock keeps each event id unique.
      testkit.advance(1)
      const role = projectRoleCreate({
        context: system,
        database,
        input: { displayName: `Role ${index}`, key: `role-${String(index).padStart(3, "0")}` },
        projectId,
        realmId,
      })
      expect(role.success).toBe(true)
    }
    const inactive = projectCreate({
      context: realmTenantContextCreate(realmId, ownerId),
      database,
      input: { authorizationRequired: false, name: "Parked", organizationId, projectAccessRequired: false },
      realmId,
    })
    expect(inactive.success).toBe(true)
    if (!inactive.success) throw new Error(inactive.errorMessage)
    expect(
      projectLifecycleSet({
        context: realmTenantContextCreate(realmId, ownerId),
        database,
        input: { status: "inactive" },
        projectId: inactive.data.project.id,
        realmId,
      }).success,
    ).toBe(true)

    const app = projectServerAppCreate({ database, publicOrigin: `https://${domain}` })
    const tokenFor = (userId: string) => {
      const issued = sessionIssue({
        assurance: "authenticated",
        authenticationMethod: "password",
        database,
        realmId,
        subjectId: userId,
        userId,
      })
      expect(issued.success).toBe(true)
      if (!issued.success) throw new Error("The route session could not be issued.")
      return issued.data.token
    }
    const get = (path: string, userId: string) =>
      app.request(`https://${domain}/realms/${realmId}${path}`, {
        headers: { authorization: `Bearer ${tokenFor(userId)}` },
      })

    for (const [label, userId] of [
      ["owner", ownerId],
      ["member", memberId],
      ["outsider", outsiderId],
    ] as const) {
      const plain = await get(`/projects?organizationId=${organizationId}&status=all`, userId)
      expect(plain.status).toBe(200)
      const plainBody = (await plain.json()) as { items: RouteItem[] }
      expect(plainBody.items.every((item) => !("roles" in item))).toBe(true)

      const included = await get(`/projects?organizationId=${organizationId}&status=all&include=roles`, userId)
      expect(included.status).toBe(200)
      const includedBody = (await included.json()) as { items: RouteItem[] }
      expect(includedBody.items.map((item) => item.id).sort()).toEqual(plainBody.items.map((item) => item.id).sort())

      const listed = includedBody.items.find((item) => item.id === projectId)
      const standalone = await get(`/projects/${projectId}/roles?pageSize=100`, userId)
      if (listed === undefined) {
        // Not visible to this caller: the standalone read is denied too.
        expect([label, standalone.status]).toEqual([label, 403])
        continue
      }
      if (standalone.status === 200) {
        const standaloneBody = (await standalone.json()) as {
          items: { id: string; key: string }[]
          nextPageToken?: string
        }
        expect(listed.roles).toEqual(standaloneBody.items)
        expect(listed.rolesNextPageToken).toBe(standaloneBody.nextPageToken)
        expect(listed.roles?.length).toBe(100)
        expect(typeof listed.rolesNextPageToken).toBe("string")
      } else {
        // The roles endpoint denies this caller, so the project item carries no roles.
        expect([label, listed.roles]).toEqual([label, undefined])
      }
    }

    // Inactive projects: the standalone roles endpoint answers not-found, so the item carries no roles.
    const inactiveItem = (await (
      await get(`/projects?organizationId=${organizationId}&status=inactive&include=roles`, ownerId)
    ).json()) as {
      items: RouteItem[]
    }
    expect(inactiveItem.items.length).toBe(1)
    expect(inactiveItem.items[0]?.roles).toBeUndefined()
    const inactiveStandalone = await get(`/projects/${inactive.data.project.id}/roles`, ownerId)
    expect(inactiveStandalone.status).toBe(404)

    const invalid = await get("/projects?include=members", ownerId)
    expect(invalid.status).toBe(400)
  })
})
