import { describe, expect, test } from "bun:test"
import { directoryAdminDemoPeople } from "./directoryAdminDemoDirectoryFixtures.js"
import { directoryUserProfileDemoAdapterCreate } from "./directoryUserProfileDemoAdapterCreate.js"

describe("directory user profile demo adapter", () => {
  const adapter = directoryUserProfileDemoAdapterCreate(
    () => "success",
    () => "realm-admin",
  )

  test("every person listed on the demo users page resolves to a profile", async () => {
    for (const entry of directoryAdminDemoPeople) {
      const result = await adapter.userGet(entry.user.id)
      expect(result.success).toBe(true)
      if (result.success) expect(result.data.user?.email).toBe(entry.user.email)
    }
  })

  test("the hub user keeps resolving", async () => {
    const result = await adapter.userGet("01900000-0000-7000-8000-000000000021")
    expect(result.success).toBe(true)
  })

  test("an unknown id stays not found", async () => {
    const result = await adapter.userGet("01900000-0000-7000-8000-000000009999")
    expect(result.success).toBe(false)
  })
})
