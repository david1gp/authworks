import { expect } from "@playwright/test"
import { e2eTest as test } from "./harness/e2eTest.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { productionE2eCredentialsGet } from "./productionE2eCredentialsGet.js"

test("unknown user and wrong password have the same generic error; correct credentials still work", async ({
  page,
}) => {
  const credentials = productionE2eCredentialsGet()
  if (!credentials.success) throw new Error(credentials.errorMessage)
  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(`unknown-${crypto.randomUUID()}@e2e.authworks.test`, "Wrong Password 123!")
  await login.expectInvalid()
  await login.signIn(credentials.data.username, "Wrong Password 123!")
  await login.expectInvalid()
  await login.signIn(credentials.data.username, credentials.data.password)
  await expect(page).toHaveURL(/\/account$/)
})

test("logout revokes the session even after navigating back", async ({ page }) => {
  const credentials = productionE2eCredentialsGet()
  if (!credentials.success) throw new Error(credentials.errorMessage)
  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(credentials.data.username, credentials.data.password)
  await expect(page).toHaveURL(/\/account$/)
  await page.getByRole("link", { name: "Sign out" }).first().click()
  await expect(page).toHaveURL(/\/login\/logout/)
  await page.getByRole("button", { name: "Sign out", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Signed out" })).toBeVisible()
  await page.goto("/account")
  await expect(page).toHaveURL(/\/login/)
  await page.goBack()
  // Going back must never restore the account: let any app redirect settle on a login route first, so the
  // next navigation is not aborted by that in-flight redirect.
  await expect(page).toHaveURL(/\/login/)
  await page.waitForLoadState()
  await page.goto("/account")
  await expect(page).toHaveURL(/\/login/)
})
