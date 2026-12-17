import type { Page, Route } from "@playwright/test"
import { expect } from "@playwright/test"
import { anonymousLoginContextRouteFulfill } from "./fixtures/anonymousLoginContextRouteFulfill.js"
import { consentDiscoveryFixture } from "./fixtures/consentDiscoveryFixture.js"
import { consentInteractionErrorFixture } from "./fixtures/consentInteractionErrorFixture.js"
import { consentInteractionFixture } from "./fixtures/consentInteractionFixture.js"
import { consentRedirectFixtureCreate } from "./fixtures/consentRedirectFixtureCreate.js"
import { loginCsrfFixture } from "./fixtures/loginCsrfFixture.js"
import { loginRecentSessionsFixture } from "./fixtures/loginRecentSessionsFixture.js"
import { e2eBrowserConsoleTest as test } from "./harness/e2eBrowserConsoleTest.js"

const handle = "a".repeat(43)

type ConsentRouteHandler = (route: Route, pathname: string) => Promise<unknown> | unknown

async function consentBackendMock(page: Page, handler: ConsentRouteHandler, interactionStatus = 200) {
  const requests: { body: string; pathname: string }[] = []
  await page.route(/^https?:\/\/[^/]+\/(?:realms\/|organization-discovery|oauth2\/)/, async (route) => {
    const pathname = new URL(route.request().url()).pathname
    requests.push({ body: route.request().postData() ?? "", pathname })
    if (pathname === "/organization-discovery") return route.fulfill({ json: consentDiscoveryFixture.body })
    if (pathname.endsWith("/sessions/csrf")) return route.fulfill({ json: loginCsrfFixture.body })
    if (pathname.endsWith("/sessions/recent")) return route.fulfill({ json: loginRecentSessionsFixture.body })
    const anonymous = anonymousLoginContextRouteFulfill(route, pathname)
    if (anonymous !== undefined) return anonymous
    if (pathname === "/oauth2/interaction")
      return interactionStatus === 200
        ? route.fulfill({ json: consentInteractionFixture.body })
        : route.fulfill({ json: consentInteractionErrorFixture.body, status: interactionStatus })
    return handler(route, pathname)
  })
  return requests
}

async function consentRedirectMock(page: Page, decision: "approve" | "deny", state: string) {
  return consentBackendMock(page, (route, pathname) => {
    if (pathname !== "/oauth2/consent") return route.fulfill({ json: {} })
    const origin = new URL(route.request().url()).origin
    const redirect =
      decision === "approve"
        ? `${origin}/rp/callback?code=code-e2e&state=${state}`
        : `${origin}/rp/callback?error=access_denied&state=${state}`
    return route.fulfill({ json: consentRedirectFixtureCreate(redirect).body })
  })
}

test("production consent approves on /login/consent and follows the RP redirect", async ({ page }) => {
  const requests = await consentRedirectMock(page, "approve", "consent-e2e")
  await page.goto(`/login/consent?interaction=${handle}`)

  await expect(page.getByRole("heading", { name: "Example app" })).toBeVisible()
  await expect(page.getByText("Verify your identity")).toBeVisible()
  await expect(page.getByText("mystery-scope")).toBeVisible()

  await page.getByRole("button", { name: "Approve" }).click()
  await page.waitForURL((url) => url.searchParams.get("code") === "code-e2e")
  expect(page.url()).toContain("/rp/callback")
  expect(requests.map((request) => request.pathname)).toContain("/oauth2/consent")
  const consent = requests.find((request) => request.pathname === "/oauth2/consent")
  expect(consent?.body).toContain('"decision":"approve"')
})

test("production consent denies on /login/consent and follows the access-denied redirect", async ({ page }) => {
  await consentRedirectMock(page, "deny", "deny-e2e")
  await page.goto(`/login/consent?interaction=${handle}`)

  await expect(page.getByRole("heading", { name: "Example app" })).toBeVisible()
  await page.getByRole("button", { name: "Deny" }).click()
  await page.waitForURL((url) => url.searchParams.get("error") === "access_denied")
  expect(page.url()).toContain("state=deny-e2e")
})

test("production consent routes an unauthenticated visit to sign-in preserving the interaction", async ({ page }) => {
  await consentBackendMock(page, (route) => route.fulfill({ json: {} }))
  await page.goto(`/consent?interaction=${handle}`)

  await expect(page).toHaveURL(new RegExp(`/login\\?return_to=${encodeURIComponent(`/consent?interaction=${handle}`)}`))
})

test("production consent shows the expired panel with a sign-in link for invalid interactions", async ({ page }) => {
  await consentBackendMock(
    page,
    (route, pathname) => (pathname === "/oauth2/consent" ? route.fulfill({ json: {} }) : route.fulfill({ json: {} })),
    400,
  )
  await page.goto(`/login/consent?interaction=${handle}`)

  await expect(page.getByRole("heading", { name: "Authorization request expired" })).toBeVisible()
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).toHaveURL(new RegExp(`/login\\?interaction=${handle}$`))
})

test("production consent shows the missing panel without fetching when the handle is absent", async ({ page }) => {
  const requests = await consentBackendMock(page, (route) => route.fulfill({ json: {} }))
  await page.goto("/login/consent")

  await expect(page.getByRole("heading", { name: "No authorization request" })).toBeVisible()
  expect(requests.map((request) => request.pathname)).not.toContain("/oauth2/interaction")
})
