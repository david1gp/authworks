import { afterAll, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { mailDevelopmentConfigurationCreate } from "../features/email/server/mailDevelopmentConfigurationCreate.js"
import { serverApplicationCreate } from "./serverApplicationCreate.js"

const directory = await mkdtemp(join(tmpdir(), "authworks-composition-"))
afterAll(async () => {
  await rm(directory, { force: true, recursive: true })
})

test("production refuses to start without AUTHWORKS_SYSTEM_SECRET", () => {
  const result = serverApplicationCreate({
    databasePath: join(directory, "missing-secret.sqlite"),
    production: true,
    ...mailDevelopmentConfigurationCreate("https://auth.example.test"),
  })
  expect(result.success).toBe(false)
  if (!result.success) expect(result.errorMessage).toContain("AUTHWORKS_SYSTEM_SECRET")
})

test("production refuses to start with a whitespace-only AUTHWORKS_SYSTEM_SECRET", () => {
  const result = serverApplicationCreate({
    databasePath: join(directory, "blank-secret.sqlite"),
    production: true,
    systemSecret: "   ",
    ...mailDevelopmentConfigurationCreate("https://auth.example.test"),
  })
  expect(result.success).toBe(false)
})

test("non-production starts without AUTHWORKS_SYSTEM_SECRET", () => {
  const result = serverApplicationCreate({
    databasePath: join(directory, "development.sqlite"),
    production: false,
    ...mailDevelopmentConfigurationCreate("https://auth.example.test"),
  })
  expect(result.success).toBe(true)
  if (result.success) result.data.stop()
})
