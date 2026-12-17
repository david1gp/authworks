import { expect, test } from "bun:test"
import { systemSecretProductionValidate } from "./systemSecretProductionValidate.js"

test("production system secret validation refuses a missing secret", () => {
  const result = systemSecretProductionValidate(undefined)
  expect(result.success).toBe(false)
  if (!result.success) expect(result.errorMessage).toContain("AUTHWORKS_SYSTEM_SECRET")
})

test("production system secret validation refuses an empty or whitespace-only secret", () => {
  expect(systemSecretProductionValidate("").success).toBe(false)
  expect(systemSecretProductionValidate("   ").success).toBe(false)
})

test("production system secret validation accepts a configured secret", () => {
  expect(systemSecretProductionValidate("configured-system-secret")).toEqual({
    data: "configured-system-secret",
    success: true,
  })
})
