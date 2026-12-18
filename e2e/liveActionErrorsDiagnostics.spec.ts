import { expect } from "@playwright/test"
import * as v from "valibot"
import { e2eTest as test } from "./harness/e2eTest.js"
import { liveErrorBodySchema, liveRequestIdPattern } from "./liveActionErrorsSupport.js"
import { liveLoginScreen } from "./liveLoginScreen.js"

// Diagnostics on the wire: every API response carries a request id, JSON API misses are catalog errors, and a
// client-supplied id is only kept when the server accepts it. The request fixture talks to the live server directly.

const missingApiPath = (suffix: string) => `/api/e2e-missing-${suffix}`

test("an unknown API path answers JSON 404 platform.not-found whose request id is the id that was sent", async ({
  request,
}) => {
  const sent = `e2e-diag-${crypto.randomUUID()}`
  const response = await request.get(missingApiPath(crypto.randomUUID()), {
    headers: { accept: "application/json", "x-request-id": sent },
  })
  expect(response.status()).toBe(404)
  expect(response.headers()["content-type"] ?? "").toContain("application/json")
  expect(response.headers()["x-request-id"]).toBe(sent)
  const body = v.parse(liveErrorBodySchema, await response.json())
  expect(body.error.code).toBe("platform.not-found")
  expect(body.error.requestId).toBe(sent)
})

test("a state-changing request to an unknown API path also answers the JSON catalog error", async ({ request }) => {
  const response = await request.post(missingApiPath(crypto.randomUUID()), {
    data: { probe: true },
    headers: { "content-type": "application/json" },
  })
  expect(response.status()).toBe(404)
  const requestId = response.headers()["x-request-id"] ?? ""
  expect(requestId).toMatch(liveRequestIdPattern)
  const body = v.parse(liveErrorBodySchema, await response.json())
  expect(body.error.code).toBe("platform.not-found")
  expect(body.error.requestId).toBe(requestId)
})

test("a browser document request to an unknown path keeps the plain 404, not the API catalog body", async ({
  request,
}) => {
  const response = await request.get(missingApiPath(crypto.randomUUID()), {
    headers: { accept: "text/html" },
  })
  expect(response.status()).toBe(404)
  expect(response.headers()["content-type"] ?? "").not.toContain("application/json")
  expect(await response.text()).toBe("404 Not Found")
})

test("a client request id that is too short is replaced by a server id, and the body carries that same id", async ({
  request,
}) => {
  const response = await request.get(missingApiPath(crypto.randomUUID()), {
    headers: { accept: "application/json", "x-request-id": "short" },
  })
  expect(response.status()).toBe(404)
  const requestId = response.headers()["x-request-id"] ?? ""
  expect(requestId).not.toBe("short")
  expect(requestId).toMatch(liveRequestIdPattern)
  const body = v.parse(liveErrorBodySchema, await response.json())
  expect(body.error.requestId).toBe(requestId)
})

test("a successful API response echoes a valid client request id in the x-request-id header", async ({ request }) => {
  const sent = `e2e-health-${crypto.randomUUID()}`
  const response = await request.get("/health", { headers: { "x-request-id": sent } })
  expect(response.ok()).toBe(true)
  expect(response.headers()["x-request-id"]).toBe(sent)
})

test("SPA routes still render in the browser after an unknown API path was requested", async ({ page, request }) => {
  await request.get(missingApiPath(crypto.randomUUID()), { headers: { accept: "application/json" } })
  await liveLoginScreen(page).open()
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible()
  await expect(page.getByText("Something went wrong.", { exact: true })).toHaveCount(0)
})
