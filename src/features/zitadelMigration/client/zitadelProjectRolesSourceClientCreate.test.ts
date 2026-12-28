import { expect, test } from "bun:test"
import { OrganizationService, UserService } from "@adaptive-ds/zitadel-cli/v2"
import { createRouterTransport } from "@connectrpc/connect"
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

function organizationClientCreate(pages: readonly string[][], total: bigint) {
  let page = 0
  return zitadelProjectRolesSourceClientCreate({
    baseUrl: "https://source.example.com",
    token: "source-token",
    pageSize: 2,
    transport: createRouterTransport((router) => {
      router.service(OrganizationService, {
        listOrganizations: () => ({
          details: { totalResult: total },
          result: (pages[page++] ?? []).map((id) => ({ id })),
        }),
      })
    }),
  })
}

test("organizations are paged until exactly the reported number of different ones is read", async () => {
  const client = organizationClientCreate(
    [
      ["1", "2"],
      ["3", "4"],
    ],
    4n,
  )
  expect(await client.organizationIdsList()).toMatchObject({ success: true, data: ["1", "2", "3", "4"] })
})

test.each([
  [
    "an organization repeated across pages",
    [
      ["1", "2"],
      ["2", "3"],
    ],
    4n,
  ],
  ["fewer organizations than reported", [["1", "2"], ["3"]], 4n],
  [
    "more organizations than reported",
    [
      ["1", "2"],
      ["3", "4"],
    ],
    3n,
  ],
])("an organization listing with %s fails", async (_name, pages, total) => {
  const client = organizationClientCreate(pages, total)
  expect(await client.organizationIdsList()).toMatchObject({
    success: false,
    code: "zitadel-migration.source-incomplete",
  })
})

test.each([
  ["a user listed twice", ["a", "a"], 2n],
  ["a total above the listed users", ["a", "b"], 3n],
])("a user listing with %s fails", async (_name, listed, total) => {
  const client = zitadelProjectRolesSourceClientCreate({
    baseUrl: "https://source.example.com",
    token: "source-token",
    transport: createRouterTransport((router) => {
      router.service(UserService, {
        listUsers: () => ({
          details: { totalResult: total },
          result: listed.map((userId) => ({ userId, type: { case: "human" as const, value: {} } })),
        }),
      })
    }),
  })
  expect(await client.usersList([...new Set(listed)])).toMatchObject({
    success: false,
    code: "zitadel-migration.source-incomplete",
  })
})
