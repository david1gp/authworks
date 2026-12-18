import { afterEach, expect, test } from "bun:test"
import * as v from "valibot"
import { httpApiClientRequest } from "../../platform/http/httpApiClientRequest.js"
import { httpApiErrorSink } from "../../platform/http/httpApiErrorSink.js"
import { productionApiErrorLogInstall } from "./productionApiErrorLogInstall.js"

const originalConsoleError = console.error

afterEach(() => {
  httpApiErrorSink.current = undefined
  console.error = originalConsoleError
})

test("the installed browser sink logs one structured authworks.api.error line per failed Result", async () => {
  const logged: unknown[] = []
  console.error = (entry: unknown) => {
    logged.push(entry)
  }
  productionApiErrorLogInstall()

  const result = await httpApiClientRequest({
    baseUrl: "https://identity.example.test",
    fetch: async () => Response.json({ error: { code: "platform.internal", message: "body-secret" } }, { status: 503 }),
    init: { method: "PATCH" },
    op: "userProfileUpdate",
    path: "/realms/realm-one/users/user-1",
    schema: v.object({ value: v.string() }),
  })

  expect(result.success).toBe(false)
  expect(logged).toHaveLength(1)
  const entry = logged[0] as Record<string, unknown>
  expect(entry).toEqual({
    code: "platform.internal",
    event: "authworks.api.error",
    method: "PATCH",
    op: "userProfileUpdate",
    path: entry.path,
    requestId: entry.requestId,
    status: 503,
  })
  expect(String(entry.requestId)).toMatch(/^[A-Za-z0-9._-]{8,128}$/)
  expect(String(entry.path)).not.toContain("realm-one")
  expect(JSON.stringify(logged)).not.toContain("body-secret")
})
