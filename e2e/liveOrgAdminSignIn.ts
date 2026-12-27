import { expect, type Page } from "@playwright/test"

const signedInUrl = /\/realm$|\/account$|\/orgs\//
const rateLimitedText = /Too many (attempts|login requests)\./

/**
 * Signs the E2E service user (a realm administrator) in through the hosted login and opens the users page
 * of the organization the session lands in (the dev organization, the one every live sign-in discovers).
 * Returns the organization slug used in `/orgs/{slug}/...` URLs.
 *
 * Every live spec signs this one account in, and password sign-in is limited per identifier within a
 * minute, so a rate-limit answer is waited out and retried instead of failing the spec. The login page shows
 * `Too many attempts.` for `passwords.rate-limited`, and the raw server message `Too many login requests.` for
 * `platform.rate-limited` (HTTP 429), so both wordings are retried.
 */
export async function liveOrgAdminSignIn(
  page: Page,
  credentials: { readonly password: string; readonly username: string },
): Promise<string> {
  for (let attempt = 1; ; attempt += 1) {
    await page.goto("/login/password")
    await page.getByLabel("Full email address or username", { exact: true }).fill(credentials.username)
    await page.getByLabel("Password", { exact: true }).fill(credentials.password)
    await page.getByRole("button", { name: "Sign in", exact: true }).click()
    const rateLimited = page.getByRole("alert").filter({ hasText: rateLimitedText })
    try {
      await page.waitForURL(signedInUrl, { timeout: 15_000 })
      break
    } catch (failure) {
      if (attempt >= 4 || (await rateLimited.count()) === 0) throw failure
      await page.waitForTimeout(20_000)
    }
  }
  await page.goto("/admin/users")
  await page.waitForURL(/\/orgs\/[^/]+\/users/, { timeout: 30_000 })
  await expect(page.getByRole("heading", { name: "Users" }).first()).toBeVisible()
  const slug = new URL(page.url()).pathname.split("/")[2]
  if (slug === undefined || slug.length === 0)
    throw new Error("liveOrgAdminSignIn: the users page has no organization slug.")
  return slug
}
