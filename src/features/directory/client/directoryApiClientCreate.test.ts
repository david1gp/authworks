import { expect, test } from "bun:test"
import { directoryApiClientCreate } from "./directoryApiClientCreate.js"

const realmId = "01900000-0000-7000-8000-000000000001"
const organizationId = "01900000-0000-7000-8000-000000000011"

test("organization user list sends include=summary and returns the summary from the same response", async () => {
  const urls: string[] = []
  const client = directoryApiClientCreate({
    baseUrl: "https://login.example.test",
    fetch: async (input) => {
      urls.push(String(input))
      return Response.json({
        items: [],
        summary: { roles: { admin: 1, guest: 0, member: 2, owner: 1 }, total: 3 },
      })
    },
  })
  const listed = await client.directoryOrganizationUserList(realmId, organizationId, {
    include: "summary",
    pageSize: 20,
  })
  expect(urls).toHaveLength(1)
  const url = new URL(urls[0] ?? "")
  expect(url.pathname).toBe(`/realms/${realmId}/organizations/${organizationId}/users`)
  expect(url.searchParams.get("include")).toBe("summary")
  expect(listed).toMatchObject({ success: true, data: { summary: { total: 3 } } })
})

test("organization user list without include omits the summary parameter and field", async () => {
  const urls: string[] = []
  const client = directoryApiClientCreate({
    baseUrl: "https://login.example.test",
    fetch: async (input) => {
      urls.push(String(input))
      return Response.json({ items: [] })
    },
  })
  const listed = await client.directoryOrganizationUserList(realmId, organizationId)
  expect(new URL(urls[0] ?? "").searchParams.has("include")).toBe(false)
  expect(listed).toEqual({ success: true, data: { items: [] } })
})
