import { expect, test } from "bun:test"
import { projectApiClientCreate } from "./projectApiClientCreate.js"

test("bulk project role read targets the tenant /projects/roles route", async () => {
  const urls: string[] = []
  const client = projectApiClientCreate({
    baseUrl: "https://login.example.test",
    fetch: async (input) => {
      urls.push(String(input))
      return Response.json({ items: [] })
    },
  })
  const projectIds = ["01a244f5-4f4d-7000-8000-000000000001", "01a244f5-4f4d-7000-8000-000000000002"]
  await client.projectTenantRoleListMany("realm-1", projectIds, { pageSize: 100 })
  expect(urls).toHaveLength(1)
  const url = new URL(urls[0] ?? "")
  expect(url.pathname).toBe("/realms/realm-1/projects/roles")
  expect(url.searchParams.get("projectIds")).toBe(projectIds.join(","))
})
