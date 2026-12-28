import { expect, test } from "bun:test"
import { zitadelProjectRolesTargetClientCreate } from "./zitadelProjectRolesTargetClientCreate.js"

test("an Authworks listing that repeats an entry across pages fails", async () => {
  const realmId = "01900000-0000-7000-8000-000000000001"
  const role = {
    createdAt: 1,
    displayName: "Viewer",
    id: "01900000-0000-7000-8000-000000000002",
    key: "viewer",
    projectId: "01900000-0000-7000-8000-000000000003",
    realmId,
    updatedAt: 1,
  }
  let page = 0
  const client = zitadelProjectRolesTargetClientCreate({
    baseUrl: "https://target.example.com",
    realmId,
    token: "token",
    fetch: async () => Response.json({ items: [role], ...(++page === 1 ? { nextPageToken: "next" } : {}) }),
  })
  expect(await client.projectRolesList(role.projectId)).toMatchObject({
    success: false,
    code: "zitadel-migration.read-failed",
  })
})
