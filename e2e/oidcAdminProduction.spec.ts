import { expect } from "@playwright/test"
import { accountTenantOrganizationsFixtureCreate } from "./fixtures/accountTenantOrganizationsFixtureCreate.js"
import { oidcAdminFixtures as fixtures } from "./fixtures/oidcAdminFixtures.js"
import { e2eBrowserConsoleTest as test } from "./harness/e2eBrowserConsoleTest.js"
import { productionAdminSessionBootstrap } from "./productionAdminSessionBootstrap.js"

// Payloads must satisfy the public UUIDv7-shaped resource identifier schema.
const realmId = "018f0000-0000-7000-8000-000000000001"
const clientId = "018f0000-0000-7000-8000-000000000041"
const userId = "018f0000-0000-7000-8000-000000000021"
const keyId = "018f0000-0000-7000-8000-000000000061"
const realmApiPath = new RegExp(`/realms/${realmId}/(?!sessions/current(?:\\?|$))`)

test.beforeEach(async ({ page }) => {
  await productionAdminSessionBootstrap(page, {
    organizationId: "018f0000-0000-7000-8000-000000000002",
    organizationName: "Northwind Labs",
    realmId,
  })
  // Both client form states load projects on every OIDC admin screen, including documents.
  await page.route(`**/realms/${realmId}/projects*`, (route) => route.fulfill({ json: fixtures.projects.body }))
})

test("the production client list reads the realm-scoped tenant API", async ({ page }) => {
  const requested: string[] = []
  await page.route(realmApiPath, async (route) => {
    const pathname = new URL(route.request().url()).pathname
    requested.push(pathname)
    if (pathname.endsWith("/oidc/clients") || pathname.endsWith("/oidc/clients/"))
      return route.fulfill({ json: fixtures.clients.body })
    if (pathname.endsWith("/projects")) return route.fallback()
    return route.abort()
  })

  await page.goto("/realm/oidc-clients")

  // Clients render as a wide table on desktop and as a stacked record list on mobile.
  await expect(page.getByRole("table").getByText("Acme Web Portal", { exact: true })).toBeVisible()
  await expect(page.getByRole("table").getByText("https://portal.acme.example/callback", { exact: true })).toBeVisible()
  expect(requested).toContain(`/realms/${realmId}/oidc/clients`)
  // The browser must never reach the operator-only system surface.
  expect(requested.every((pathname) => !pathname.startsWith("/system/"))).toBe(true)
})

test("registering a client sends a CSRF-protected mutation and shows the secret once", async ({ page }) => {
  let createHadCsrf = false
  await page.route(realmApiPath, async (route) => {
    const request = route.request()
    const pathname = new URL(request.url()).pathname
    if (pathname.endsWith("/sessions/csrf")) return route.fulfill({ json: fixtures.csrf.body })
    if (pathname.endsWith("/oidc/clients") || pathname.endsWith("/oidc/clients/")) {
      if (request.method() === "POST") {
        createHadCsrf = request.headers()["x-csrf-token"] !== undefined
        return route.fulfill({
          json: fixtures.create.body,
        })
      }
      return route.fulfill({ json: fixtures.clients.body })
    }
    if (pathname.endsWith("/projects")) return route.fallback()
    return route.abort()
  })

  await page.goto("/realm/oidc-clients")
  await expect(page.getByRole("table").getByText("Acme Web Portal", { exact: true })).toBeVisible()

  await page.getByRole("button", { name: "Register client", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Client name", { exact: true }).fill("Production Client")
  await dialog.getByLabel("Redirect URIs", { exact: true }).fill("https://portal.acme.example/callback")
  await dialog.getByRole("button", { name: "Save", exact: true }).click()

  const panel = page.locator("[data-one-time-secret='oidc-client']")
  await expect(panel).toBeVisible()
  await expect(panel.locator("[data-secret-value]")).toContainText("p".repeat(43))
  expect(createHadCsrf).toBe(true)
})

test("rotating a client secret posts to the dedicated path and never re-reads the value", async ({ page }) => {
  let rotateHadCsrf = false
  await page.route(realmApiPath, async (route) => {
    const request = route.request()
    const pathname = new URL(request.url()).pathname
    if (pathname.endsWith("/sessions/csrf")) return route.fulfill({ json: fixtures.csrf.body })
    if (pathname.endsWith("/secret/rotate")) {
      rotateHadCsrf = request.headers()["x-csrf-token"] !== undefined
      return route.fulfill({ json: fixtures.rotateSecret.body })
    }
    if (pathname.endsWith(`/oidc/clients/${clientId}`)) return route.fulfill({ json: fixtures.client.body })
    if (pathname.endsWith("/projects")) return route.fallback()
    return route.abort()
  })

  await page.goto(`/realm/oidc-clients/${clientId}`)
  await page.getByRole("link", { name: "Credentials & lifecycle", exact: true }).click()
  await expect(page).toHaveURL(/\?tab=credentials$/)
  // The stored secret is only ever presented as redacted before rotation.
  await expect(page.locator("[data-secret-redacted]")).toBeVisible()

  await page.getByRole("button", { name: "Rotate secret", exact: true }).click()
  const confirmation = page.getByRole("alertdialog")
  await expect(confirmation).toBeVisible()
  await confirmation.getByRole("button", { name: "Continue", exact: true }).click()

  const panel = page.locator("[data-one-time-secret='oidc-client']")
  await expect(panel.locator("[data-secret-value]")).toContainText("r".repeat(43))
  expect(rotateHadCsrf).toBe(true)
})

test("signing key rotation is confirmed before the mutation is sent", async ({ page }) => {
  let rotateRequested = false
  await page.route(realmApiPath, async (route) => {
    const pathname = new URL(route.request().url()).pathname
    if (pathname.endsWith("/sessions/csrf")) return route.fulfill({ json: fixtures.csrf.body })
    if (pathname.endsWith("/signing-keys/rotate")) {
      rotateRequested = true
      return route.fulfill({ json: fixtures.rotateKey.body })
    }
    if (pathname.endsWith("/oidc/signing-keys")) return route.fulfill({ json: fixtures.signingKeys.body })
    if (pathname.endsWith("/projects")) return route.fallback()
    return route.abort()
  })

  await page.goto("/realm/signing-keys")
  await expect(page.getByRole("table").getByText(keyId, { exact: true })).toBeVisible()

  // A canceled confirmation must not send the destructive mutation.
  const confirmation = page.getByRole("alertdialog")
  await page.getByRole("button", { name: "Rotate key", exact: true }).click()
  await expect(confirmation).toBeVisible()
  await confirmation.getByRole("button", { name: "Cancel", exact: true }).click()
  await expect(confirmation).toHaveCount(0)
  await expect(page.getByRole("status")).toHaveCount(0)
  expect(rotateRequested).toBe(false)

  await page.getByRole("button", { name: "Rotate key", exact: true }).click()
  await expect(confirmation).toBeVisible()
  await confirmation.getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page.getByRole("status")).toContainText("rotated")
  expect(rotateRequested).toBe(true)
})

test("consent revocation posts to the subject's tenant path", async ({ page }) => {
  let revokeRequested = false
  await page.route(realmApiPath, async (route) => {
    const pathname = new URL(route.request().url()).pathname
    if (pathname.endsWith("/sessions/csrf")) return route.fulfill({ json: fixtures.csrf.body })
    if (pathname.endsWith("/revoke")) {
      revokeRequested = pathname.includes(`/oidc/consents/${userId}/${clientId}`)
      return route.fulfill({ json: fixtures.revoke.body })
    }
    if (pathname.endsWith("/users")) return route.fulfill({ json: fixtures.users.body })
    if (pathname.endsWith("/oidc/clients") || pathname.endsWith("/oidc/clients/"))
      return route.fulfill({ json: fixtures.clients.body })
    if (pathname.includes("/oidc/consents/"))
      return route.fulfill({
        json: fixtures.consents.body,
      })
    if (pathname.endsWith("/projects")) return route.fallback()
    return route.abort()
  })

  await page.goto("/realm/oidc-consents")
  await expect(page.getByRole("table").getByText("Acme Web Portal", { exact: true })).toBeVisible()

  const confirmation = page.getByRole("alertdialog")
  await page.getByRole("button", { name: "Revoke", exact: true }).click()
  await expect(confirmation).toBeVisible()
  await confirmation.getByRole("button", { name: "Cancel", exact: true }).click()
  await expect(confirmation).toHaveCount(0)
  expect(revokeRequested).toBe(false)

  await page.getByRole("button", { name: "Revoke", exact: true }).click()
  await expect(confirmation).toBeVisible()
  await confirmation.getByRole("button", { name: "Continue", exact: true }).click()

  await expect(page.getByRole("status")).toContainText("revoked")
  expect(revokeRequested).toBe(true)
})

test("protocol documents read the well-known endpoints and stay read-only", async ({ page }) => {
  // The shell lists the realm's tenant organizations regardless of the screen.
  await page.route(`**/realms/${realmId}/organizations`, (route) =>
    route.fulfill({ json: accountTenantOrganizationsFixtureCreate([]).body }),
  )
  await page.route("**/.well-known/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname
    if (pathname.endsWith("jwks.json")) return route.fulfill({ json: fixtures.jwks.body })
    return route.fulfill({
      json: fixtures.discovery.body,
    })
  })

  await page.goto("/realm/protocol-documents")

  await expect(page.getByText("https://auth.example", { exact: true }).first()).toBeVisible()
  await expect(page.locator("[data-read-only-notice]")).toBeVisible()
  await expect(page.getByRole("button", { name: /save|delete|remove|rotate/i })).toHaveCount(0)
})

test("permission, assurance, and tenant failures render distinct inaccessible states", async ({ page }) => {
  await page.route(realmApiPath, async (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/projects")) return route.fallback()
    return route.fulfill({ json: fixtures.forbidden.body, status: 403 })
  })
  await page.goto("/realm/oidc-clients")
  await expect(page.locator("[data-content-state='inaccessible']")).toContainText("permission")

  await page.route(realmApiPath, async (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/projects")) return route.fallback()
    return route.fulfill({ json: fixtures.assurance.body, status: 403 })
  })
  await page.goto(`/realm/oidc-clients/${clientId}`)
  await expect(page.locator("[data-content-state='inaccessible']")).toContainText("stronger")

  await page.route(realmApiPath, async (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/projects")) return route.fallback()
    return route.fulfill({ json: fixtures.tenant.body, status: 404 })
  })
  await page.goto(`/realm/oidc-clients/${clientId}`)
  await expect(page.locator("[data-content-state='inaccessible']")).toContainText("different realm")
})
