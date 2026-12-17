import { expect, test } from "@playwright/test"
import { e2eLocalApiGuardInstall } from "./harness/e2eLocalApiGuardInstall.js"

// Self-test of the local-suite guard on a fully mocked origin: no vite server and no API are involved.
const origin = "http://guard.example"

async function pageOpen(context: import("@playwright/test").BrowserContext) {
  await context.route(`${origin}/`, (route) =>
    route.fulfill({ body: "<html><body>guard</body></html>", contentType: "text/html" }),
  )
  const page = await context.newPage()
  await page.goto(`${origin}/`)
  return page
}

const apiGet = (page: import("@playwright/test").Page, path: string) =>
  page.evaluate(async (target) => {
    try {
      return (await fetch(target)).status
    } catch {
      return -1
    }
  }, path)

test("an API request no mock answers is rejected with 502 and reported", async ({ context }) => {
  const guard = await e2eLocalApiGuardInstall(context, {
    baseOrigin: origin,
    invalidResponseAllowed: [],
    passthroughAllowed: [],
  })
  const page = await pageOpen(context)

  expect(await apiGet(page, "/realms/r1/me")).toBe(502)
  expect(await guard.finish()).toEqual([expect.stringContaining("GET /realms/r1/me")])
})

test("page.route mocks and their route.fallback() delegation behave as before", async ({ context }) => {
  const guard = await e2eLocalApiGuardInstall(context, {
    baseOrigin: origin,
    invalidResponseAllowed: [],
    passthroughAllowed: [],
  })
  const page = await pageOpen(context)
  await page.route("**/realms/r1/**", (route) => route.fulfill({ json: { ok: true } }))
  await page.route("**/realms/r2/**", (route) => route.fallback())

  expect(await apiGet(page, "/realms/r1/me")).toBe(200)
  expect(await apiGet(page, "/realms/r2/me")).toBe(502)
  expect(await guard.finish()).toEqual([expect.stringContaining("GET /realms/r2/me")])
})

test("route.continue() of an API request is reported, allowances name the permitted requests", async ({ context }) => {
  const guard = await e2eLocalApiGuardInstall(context, {
    baseOrigin: origin,
    invalidResponseAllowed: [],
    passthroughAllowed: [{ pattern: /^GET \/system\/allowed$/, reason: "self-test" }],
  })
  const page = await pageOpen(context)
  await page.route("**/*", (route) =>
    new URL(route.request().url()).pathname.startsWith("/system") ? route.continue() : route.fallback(),
  )

  // `continue()` leaves the browser to the (nonexistent) network, so the fetch itself fails (-1); only the report matters.
  expect(await apiGet(page, "/system/allowed")).toBe(-1)
  expect(await apiGet(page, "/system/other")).toBe(-1)
  expect(await guard.finish()).toEqual([expect.stringContaining("GET /system/other")])
})

test("UI client invalid-response diagnostics are reported unless allowed", async ({ context }) => {
  const guard = await e2eLocalApiGuardInstall(context, {
    baseOrigin: origin,
    invalidResponseAllowed: [{ pattern: /\/realms\/r2\/me/, reason: "self-test" }],
    passthroughAllowed: [],
  })
  const page = await pageOpen(context)
  const diagnostic = (path: string) => ({
    event: "authworks.api.invalid-response",
    op: "meGet",
    path,
    reason: "invalid-schema",
    status: 200,
  })
  await page.evaluate(
    (entries) => {
      for (const entry of entries) console.error(entry)
    },
    [diagnostic("/realms/r1/me"), diagnostic("/realms/r2/me")],
  )
  await page.evaluate(() => console.error({ event: "other" }))

  expect(await guard.finish()).toEqual([expect.stringContaining("/realms/r1/me meGet")])
})
