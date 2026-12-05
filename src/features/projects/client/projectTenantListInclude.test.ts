import { expect, test } from "bun:test"
import { projectApiClientCreate } from "./projectApiClientCreate.js"

test("project list sends include=roles and parses the roles carried on each item", async () => {
  const urls: string[] = []
  const client = projectApiClientCreate({
    baseUrl: "https://login.example.test",
    fetch: async (input) => {
      urls.push(String(input))
      return Response.json({
        items: [
          {
            authorizationRequired: false,
            createdAt: 1,
            id: "01a244f5-4f4d-7000-8000-000000000001",
            name: "Listed",
            organizationId: "01a244f5-4f4d-7000-8000-000000000002",
            projectAccessRequired: false,
            realmId: "01a244f5-4f4d-7000-8000-000000000003",
            roles: [],
            rolesNextPageToken: "next",
            status: "active",
            updatedAt: 1,
          },
        ],
      })
    },
  })
  const listed = await client.projectTenantList("01a244f5-4f4d-7000-8000-000000000003", {
    include: "roles",
    organizationId: "01a244f5-4f4d-7000-8000-000000000002",
    pageSize: 100,
  })
  expect(urls).toHaveLength(1)
  const url = new URL(urls[0] ?? "")
  expect(url.pathname).toBe("/realms/01a244f5-4f4d-7000-8000-000000000003/projects")
  expect(url.searchParams.get("include")).toBe("roles")
  expect(listed.success).toBe(true)
  if (!listed.success) return
  expect(listed.data.items[0]?.roles).toEqual([])
  expect(listed.data.items[0]?.rolesNextPageToken).toBe("next")
})

test("project list without include does not send the parameter", async () => {
  const urls: string[] = []
  const client = projectApiClientCreate({
    baseUrl: "https://login.example.test",
    fetch: async (input) => {
      urls.push(String(input))
      return Response.json({ items: [] })
    },
  })
  await client.projectTenantList("01a244f5-4f4d-7000-8000-000000000003", { pageSize: 20 })
  expect(new URL(urls[0] ?? "").searchParams.has("include")).toBe(false)
})
