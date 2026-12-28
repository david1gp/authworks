import { expect, test } from "bun:test"
import { zitadelProjectRolesSourceClientCreate } from "./zitadelProjectRolesSourceClientCreate.js"

function clientCreate(total: number, available: number) {
  const organizations: string[] = []
  const client = zitadelProjectRolesSourceClientCreate({
    baseUrl: "https://source.example.com",
    token: "source-token",
    pageSize: 2,
    fetch: async (_input, init) => {
      const organizationId = new Headers(init?.headers).get("x-zitadel-orgid") ?? ""
      organizations.push(organizationId)
      const { offset, limit } = JSON.parse(String(init?.body)).query
      const result = Array.from({ length: available }, (_, index) => ({
        id: `${organizationId}-grant-${index}`,
        orgId: organizationId,
        projectId: "project",
        userId: "user",
        roleKeys: ["viewer"],
        state: "USER_GRANT_STATE_ACTIVE",
      })).slice(offset, offset + limit)
      return Response.json({ details: { totalResult: String(total) }, result })
    },
  })
  return { client, organizations }
}

test("user grants are paged completely in every organization", async () => {
  const { client, organizations } = clientCreate(3, 3)
  const result = await client.userGrantsList(["first", "second"])
  expect(result.success && result.data.length).toBe(6)
  expect(organizations).toEqual(["first", "first", "second", "second"])
})

test("an incomplete user grant listing fails instead of returning partial data", async () => {
  const { client } = clientCreate(5, 3)
  expect(await client.userGrantsList(["first"])).toMatchObject({
    success: false,
    code: "zitadel-migration.source-incomplete",
  })
})
