import { AxeBuilder } from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"
import { accountTenantOrganizationsFixtureCreate } from "./fixtures/accountTenantOrganizationsFixtureCreate.js"
import { anonymousSessionCurrentFixture } from "./fixtures/anonymousSessionCurrentFixture.js"
import { loginCsrfFixture } from "./fixtures/loginCsrfFixture.js"
import { loginPasswordPolicyFixture } from "./fixtures/loginPasswordPolicyFixture.js"
import { loginRecentSessionsFixture } from "./fixtures/loginRecentSessionsFixture.js"
import { shellAuthenticationMethodsFixture } from "./fixtures/shellAuthenticationMethodsFixture.js"
import { shellConsentsFixture } from "./fixtures/shellConsentsFixture.js"
import { shellCurrentUserFixture } from "./fixtures/shellCurrentUserFixture.js"
import { shellDirectorySummaryFixture } from "./fixtures/shellDirectorySummaryFixture.js"
import { shellDirectoryTeamsFixture } from "./fixtures/shellDirectoryTeamsFixture.js"
import { shellDirectoryUsersFixture } from "./fixtures/shellDirectoryUsersFixture.js"
import { shellDiscoveryFixture } from "./fixtures/shellDiscoveryFixture.js"
import { shellEffectiveAccessFixture } from "./fixtures/shellEffectiveAccessFixture.js"
import { shellEmailsFixture } from "./fixtures/shellEmailsFixture.js"
import { shellEventsFixture } from "./fixtures/shellEventsFixture.js"
import { shellExternalIdentitiesFixture } from "./fixtures/shellExternalIdentitiesFixture.js"
import { shellExternalProvidersFixture } from "./fixtures/shellExternalProvidersFixture.js"
import { shellMyInvitationsFixture } from "./fixtures/shellMyInvitationsFixture.js"
import { shellOrganizationSwitchFixture } from "./fixtures/shellOrganizationSwitchFixture.js"
import { shellOrganizationsFixture } from "./fixtures/shellOrganizationsFixture.js"
import { shellOrgInvitationsFixture } from "./fixtures/shellOrgInvitationsFixture.js"
import { shellPasskeysFixture } from "./fixtures/shellPasskeysFixture.js"
import { shellRealmFixture } from "./fixtures/shellRealmFixture.js"
import { shellRealmSummaryFixture } from "./fixtures/shellRealmSummaryFixture.js"
import { shellRefreshTokensFixture } from "./fixtures/shellRefreshTokensFixture.js"
import { shellRestrictedUserFixture } from "./fixtures/shellRestrictedUserFixture.js"
import { shellSecurityHistoryFixture } from "./fixtures/shellSecurityHistoryFixture.js"
import { shellSessionFixture } from "./fixtures/shellSessionFixture.js"
import { shellSessionsFixture } from "./fixtures/shellSessionsFixture.js"
import { shellSwitchOrganizationsFixture } from "./fixtures/shellSwitchOrganizationsFixture.js"
import { shellUserDetailFixtures } from "./fixtures/shellUserDetailFixtures.js"
import { shellWhatsappUsageFixture } from "./fixtures/shellWhatsappUsageFixture.js"
import { e2eBrowserConsoleTest as test } from "./harness/e2eBrowserConsoleTest.js"

const realmId = "01900000-0000-7000-8000-000000000001"

test.beforeEach(async ({ page }) => {
  await page.route(`**/realms/${realmId}/whatsapp-otp/usage**`, (route) =>
    route.fulfill({ json: shellWhatsappUsageFixture.body }),
  )
  await page.route(`**/realms/${realmId}/events**`, (route) => route.fulfill({ json: shellEventsFixture.body }))
  await page.route(`**/realms/${realmId}/summary`, (route) => route.fulfill({ json: shellRealmSummaryFixture.body }))
  await page.route(`**/realms/${realmId}/organizations/*/invitations**`, (route) =>
    route.fulfill({ json: shellOrgInvitationsFixture.body }),
  )
  await page.route(`**/realms/${realmId}/me/invitations**`, (route) =>
    route.fulfill({ json: shellMyInvitationsFixture.body }),
  )
  await page.route("**/organization-discovery", (route) => route.fulfill({ json: shellDiscoveryFixture.body }))
  await page.route(`**/realms/${realmId}/organizations`, (route) =>
    route.fulfill({ json: accountTenantOrganizationsFixtureCreate(shellOrganizationsFixture.body.items).body }),
  )
  await page.route(`**/realms/${realmId}/sessions/recent`, (route) =>
    route.fulfill({ json: loginRecentSessionsFixture.body }),
  )
  await page.route(`**/realms/${realmId}/sessions/current`, (route) =>
    route.fulfill({ json: shellSessionFixture.body }),
  )
  await page.route(`**/realms/${realmId}/me/emails`, (route) =>
    route.fulfill({
      json: shellEmailsFixture.body,
    }),
  )
  await page.route(`**/realms/${realmId}/me`, (route) =>
    route.fulfill({
      json: shellCurrentUserFixture.body,
    }),
  )
  await page.route(`**/realms/${realmId}/me/organizations`, (route) =>
    route.fulfill({
      json: shellOrganizationsFixture.body,
    }),
  )
  await page.route(`**/realms/${realmId}`, (route) => route.fulfill({ json: shellRealmFixture.body }))
  await page.route(`**/realms/${realmId}/me/sessions`, (route) => route.fulfill({ json: shellSessionsFixture.body }))
  await page.route(`**/realms/${realmId}/passkeys`, (route) => route.fulfill({ json: shellPasskeysFixture.body }))
  await page.route(`**/realms/${realmId}/me/authentication-methods`, (route) =>
    route.fulfill({
      json: shellAuthenticationMethodsFixture.body,
    }),
  )
  await page.route(`**/realms/${realmId}/me/external-identities`, (route) =>
    route.fulfill({ json: shellExternalIdentitiesFixture.body }),
  )
  await page.route(`**/realms/${realmId}/me/external-identity-providers`, (route) =>
    route.fulfill({ json: shellExternalProvidersFixture.body }),
  )
  await page.route(`**/realms/${realmId}/me/refresh-tokens**`, (route) =>
    route.fulfill({ json: shellRefreshTokensFixture.body }),
  )
  await page.route(`**/realms/${realmId}/me/security-history**`, (route) =>
    route.fulfill({ json: shellSecurityHistoryFixture.body }),
  )
  await page.route(`**/realms/${realmId}/me/effective-access**`, (route) =>
    route.fulfill({ json: shellEffectiveAccessFixture.body }),
  )
  await page.route(`**/realms/${realmId}/me/consents`, (route) => route.fulfill({ json: shellConsentsFixture.body }))
  await page.route(`**/realms/${realmId}/password-policy`, (route) =>
    route.fulfill({ json: loginPasswordPolicyFixture.body }),
  )
})

/** Serves the tenant user-detail reads (profile, access, sign-in methods, sessions; teams and people come from `directoryUsersBackendMock`) for `userId`. */
async function userDetailBackendMock(page: Page, userId: string): Promise<void> {
  const userPath = `/realms/${realmId}/users/${userId}`
  await page.route(new RegExp(`${userPath}(?:/[a-z-]+)?(?:\\?.*)?$`), (route) => {
    const pathname = new URL(route.request().url()).pathname
    if (pathname === userPath) return route.fulfill({ json: shellUserDetailFixtures.user.body })
    if (pathname === `${userPath}/access`) return route.fulfill({ json: shellUserDetailFixtures.access.body })
    if (pathname === `${userPath}/authentication-methods`)
      return route.fulfill({ json: shellUserDetailFixtures.authenticationMethods.body })
    if (pathname === `${userPath}/sessions`) return route.fulfill({ json: shellUserDetailFixtures.sessions.body })
    return route.fallback()
  })
}

test("production focus and authenticated shells render without network adapters", async ({ page }) => {
  // `/login` now renders its own branded shell through the login feature adapter, so the shared
  // focus shell is exercised through `/consent` instead.
  await page.goto("/consent")
  await expect(page.getByRole("heading", { name: "Application consent", exact: true })).toBeVisible()
  await expect(page.locator('[data-shell="focus"]')).toBeVisible()
  await expect(page.getByRole("heading", { name: "No authorization request", exact: true })).toBeVisible()
  await expect(page.getByText("Production route placeholder")).toHaveCount(0)

  await page.goto("/account#devices-applications")
  const accountSection = page.locator("#devices-applications")
  await expect(accountSection.getByRole("heading", { name: "Devices and applications", exact: true })).toBeVisible()
  // The account workspace renders its sections inline; the section shortcut links live on the
  // section headings as stable-anchor permalinks. The toolbar keeps language and sign-out inline
  // with the profile header.
  const toolbar = page.locator("[data-account-toolbar]")
  await expect(toolbar.getByRole("combobox", { name: "Language", exact: true })).toBeVisible()
  await expect(toolbar.getByRole("link", { name: "Sign out", exact: true })).toBeVisible()
  for (const [id, label] of [
    ["profile", "Profile"],
    ["security", "Security"],
    ["devices-applications", "Devices and applications"],
    ["access", "Access"],
    ["danger-zone", "Danger zone"],
  ] as const) {
    const permalink = page.locator(`#${id}`).getByRole("link", { name: label, exact: true })
    await expect(permalink).toBeVisible()
    await expect(permalink).toHaveAttribute("href", `#${id}`)
  }
  // The account header scrolls with the page rather than sticking to the top.
  // The product has a single realm, so the shell no longer renders a realm chooser. The organization
  // control only appears when the signed-in user actually belongs to more than one organization.
  await expect(page.getByLabel("Realm")).toHaveCount(0)
  await expect(page.locator('header select[aria-label="Organization"]')).toHaveCount(0)
  await expect(page.getByLabel("Language").locator("..").locator("svg")).toHaveCount(1)
  await expect(page.getByRole("link", { name: "Sign out", exact: true }).locator("svg")).toHaveCount(1)

  await page.goto("/invitations")
  await expect(page.getByRole("heading", { name: "Invitations", exact: true })).toBeVisible()

  await userDetailBackendMock(page, "user-42")
  await directoryUsersBackendMock(page)
  await page.goto("/orgs/customer-identity/users/user-42")
  // The mocked tenant user is the shell fixture user, so the profile heading shows their display name.
  await expect(page.getByRole("heading", { name: "Customer user", exact: true, level: 1 })).toBeVisible()
  await expect(
    page
      .getByRole("navigation", { name: "User detail navigation", exact: true })
      .getByRole("link", { name: "Users", exact: true }),
  ).toHaveAttribute("aria-current", "page")
})

test("unauthenticated protected routes redirect to login with their destination preserved", async ({ page }) => {
  await page.route(`**/realms/${realmId}/sessions/current`, (route) =>
    route.fulfill({ json: anonymousSessionCurrentFixture.body, status: 401 }),
  )

  await page.goto("/admin/not-a-screen?from=bookmark#details")

  await expect(page).toHaveURL("/login?return_to=%2Fadmin%2Fnot-a-screen%3Ffrom%3Dbookmark%23details")
  expect(new URL(page.url()).searchParams.get("return_to")).toBe("/admin/not-a-screen?from=bookmark#details")
})

/**
 * Serves the empty people list behind the slug-redirect tests so the Users heading renders
 * deterministically without depending on directory content.
 */
async function directoryUsersBackendMock(page: Page): Promise<void> {
  await page.route(/\/organizations\/[^/]+\/users/, async (route) => {
    const pathname = new URL(route.request().url()).pathname
    if (pathname.endsWith("/users/summary")) return route.fulfill({ json: shellDirectorySummaryFixture.body })
    if (pathname.endsWith("/users")) return route.fulfill({ json: shellDirectoryUsersFixture.body })
    return route.fallback()
  })
  await page.route(/\/organizations\/[^/]+\/teams/, async (route) => {
    const pathname = new URL(route.request().url()).pathname
    if (pathname.endsWith("/teams")) return route.fulfill({ json: shellDirectoryTeamsFixture.body })
    return route.fallback()
  })
}

test("a removed org deep link redirects to the default organization users page", async ({ page }) => {
  await directoryUsersBackendMock(page)
  await page.goto("/admin/users")

  await expect(page).toHaveURL(/\/orgs\/customer-identity\/users$/)
  await expect(page.getByRole("heading", { name: "Users" }).first()).toBeVisible()
})

test("a removed bare entry point redirects an organization-only user to the default organization", async ({ page }) => {
  await page.route(`**/realms/${realmId}/me`, (route) =>
    route.fulfill({
      json: shellRestrictedUserFixture.body,
    }),
  )

  await page.goto("/admin")

  // The organization page itself is realm-administered, so the redirect target renders the
  // insufficient-permission panel for organization-only users; the URL still carries the slug.
  await expect(page).toHaveURL(/\/orgs\/customer-identity$/)
  await expect(page.getByRole("heading", { name: "Access unavailable" })).toBeVisible()
})

test("an unknown organization slug renders the inaccessible panel instead of another org", async ({ page }) => {
  await page.goto("/orgs/unknown-slug/users")

  await expect(page).toHaveURL(/\/orgs\/unknown-slug\/users$/)
  await expect(page.getByRole("heading", { name: "Destination unavailable" })).toBeVisible()
})

test("the organization switcher navigates to the same subpath under the new slug", async ({ page }) => {
  const secondOrganizationId = "01900000-0000-7000-8000-000000000003"
  const secondOrganizationSlug = "second-organization"
  const switchRequests: string[] = []
  await page.route(`**/realms/${realmId}/organizations`, (route) =>
    route.fulfill({ json: accountTenantOrganizationsFixtureCreate(shellSwitchOrganizationsFixture.body.items).body }),
  )
  await page.route(`**/realms/${realmId}/me/organizations`, (route) =>
    route.fulfill({
      json: shellSwitchOrganizationsFixture.body,
    }),
  )
  await page.route(`**/realms/${realmId}/sessions/csrf`, (route) => route.fulfill({ json: loginCsrfFixture.body }))
  await page.route(`**/realms/${realmId}/me/organizations/switch`, async (route) => {
    switchRequests.push(route.request().postData() ?? "")
    return route.fulfill({
      json: shellOrganizationSwitchFixture.body,
    })
  })

  await directoryUsersBackendMock(page)
  await page.goto("/orgs/customer-identity/users")
  await expect(page.getByRole("heading", { name: "Users" }).first()).toBeVisible()

  await page.locator("[data-admin-context-switcher]").click()
  await page.locator('[data-admin-context-option="organization"]').filter({ hasText: "Second organization" }).click()

  await expect(page).toHaveURL(new RegExp(`/orgs/${secondOrganizationSlug}/users$`))
  expect(switchRequests).toHaveLength(1)
  expect(JSON.parse(switchRequests[0] ?? "{}")).toEqual({ organizationId: secondOrganizationId })
})

test("an unauthenticated invitation link lands on login with its token preserved", async ({ page }) => {
  await page.route(`**/realms/${realmId}/sessions/current`, (route) =>
    route.fulfill({ json: anonymousSessionCurrentFixture.body, status: 401 }),
  )

  await page.goto("/invitations/accept?token=invite-token-fixture")

  await expect(page).toHaveURL("/login?return_to=%2Finvitations%2Faccept%3Ftoken%3Dinvite-token-fixture")
  expect(new URL(page.url()).searchParams.get("return_to")).toBe("/invitations/accept?token=invite-token-fixture")
})

test("account workspace exposes its sections and toolbar controls on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/account")

  const toolbar = page.locator("[data-account-toolbar]")
  await expect(toolbar.getByRole("combobox", { name: "Language", exact: true })).toBeVisible()
  await expect(toolbar.getByRole("link", { name: "Sign out", exact: true })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Danger zone", exact: true })).toBeVisible()
  // The account workspace renders sections inline without a contextual sidebar.
  await expect(page.locator("aside")).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Open sidebar" })).toHaveCount(0)
})

test("account section headings are clickable permalinks to their stable anchors", async ({ page }) => {
  await page.goto("/account")

  for (const [id, name] of [
    ["profile", "Profile"],
    ["security", "Security"],
    ["devices-applications", "Devices and applications"],
    ["access", "Access"],
    ["danger-zone", "Danger zone"],
  ] as const) {
    const permalink = page.locator(`#${id}`).getByRole("link", { name, exact: true })
    await expect(permalink).toHaveAttribute("href", `#${id}`)
  }

  await page.locator("#security").getByRole("link", { name: "Security", exact: true }).click()
  await expect(page).toHaveURL(/#security$/)
})

test("account workspace keeps identity details consolidated and targets sections with anchors", async ({ page }) => {
  await page.goto("/account#profile")

  const profileSection = page.locator("#profile")
  const profilePermalink = profileSection.getByRole("link", { name: "Profile", exact: true })
  await expect(profilePermalink).toHaveAttribute("href", "#profile")
  await expect(profileSection.getByText("@customer-user")).toBeVisible()
  await expect(profileSection.getByText("user@customer.example", { exact: true }).first()).toBeVisible()
  await expect(page.getByText("Sign-in details", { exact: true })).toHaveCount(0)
  await expect(page.locator("aside")).toHaveCount(0)

  await page.goto("/account#devices-applications")
  await expect(
    page.locator("#devices-applications").getByRole("heading", { name: "Devices and applications" }),
  ).toBeVisible()
})

test("account workspace uses full-width content without a contextual sidebar", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto("/account")

  const content = page.locator("main").locator("..")
  await expect(page.locator("aside")).toHaveCount(0)
  await expect(content).toHaveCSS("margin-left", "0px")
  await expect(page.getByRole("button", { name: "Close sidebar" })).toHaveCount(0)
})

test("representative production login, account, and administration views have no serious axe violations", async ({
  page,
}) => {
  for (const viewport of [
    { height: 720, width: 1280 },
    { height: 844, width: 390 },
  ]) {
    await page.setViewportSize(viewport)
    for (const path of ["/login/password", "/account", "/admin"]) {
      await page.goto(path)
      // The removed /admin prefix redirects by permission; the realm administrator lands on /realm.
      if (path === "/admin") await expect(page).toHaveURL(/\/realm$/)
      await expect(page.locator("main")).toBeVisible()
      if (path === "/admin" && viewport.width === 1280) {
        const identity = page.getByRole("button", { name: "User menu: Customer user", exact: true })
        await expect(identity).toBeVisible()
        await expect(identity.getByText("Customer user", { exact: true })).toBeVisible()
      }
      const accessibility = await new AxeBuilder({ page }).analyze()
      expect(
        accessibility.violations.filter(
          (violation) => violation.impact === "serious" || violation.impact === "critical",
        ),
      ).toEqual([])
    }
  }
})
