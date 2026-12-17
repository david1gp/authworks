import { expect, type Page } from "@playwright/test"
import * as v from "valibot"
import { e2eMailSinkCursorRead } from "./harness/e2eMailSinkCursorRead.js"
import { e2eMailSinkLinkWait } from "./harness/e2eMailSinkLinkWait.js"
import { e2eTest as test } from "./harness/e2eTest.js"
import { e2eTestEmailCreate } from "./harness/e2eTestEmailCreate.js"
import { liveAccountConsentClientCreate } from "./liveAccountConsentCreate.js"
import { liveAccountPasswordScreen } from "./liveAccountPasswordScreen.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveSignOut } from "./liveSignOut.js"
import { liveTotpCodeCreate } from "./liveTotpCodeCreate.js"
import { type LiveUserFixture, liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { type E2eWorkflowContext, e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

const meResponseSchema = v.looseObject({
  user: v.looseObject({
    email: v.string(),
    profile: v.looseObject({ displayName: v.optional(v.string()), nickName: v.optional(v.string()) }),
  }),
})
const emailsResponseSchema = v.looseObject({
  items: v.array(v.looseObject({ email: v.string(), isPrimary: v.boolean(), verified: v.boolean() })),
})
const sessionsResponseSchema = v.looseObject({
  items: v.array(v.looseObject({ current: v.boolean(), id: v.string() })),
})
const consentsResponseSchema = v.looseObject({
  items: v.array(v.looseObject({ clientId: v.string() })),
})
const methodsResponseSchema = v.looseObject({
  totp: v.looseObject({ enrolled: v.boolean() }),
})

async function accountSignIn(page: Page, user: LiveUserFixture, password: string): Promise<void> {
  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, password)
  await expect(page).toHaveURL(/\/account$/)
}

/** One API session for the fixture user, reused for every read in a test so the per-IP login limit is not spent. */
async function apiSessionOpen(context: E2eWorkflowContext, user: LiveUserFixture, password: string) {
  const session = await context.api.login(user.realmId, user.userName, password)
  return {
    get: <T>(path: string, schema: v.GenericSchema<T>): Promise<T> =>
      context.api.authenticatedJson(
        session,
        "GET",
        `/realms/${encodeURIComponent(user.realmId)}${path}`,
        undefined,
        schema,
        `liveAccount.get${path}`,
      ),
  }
}

test("a profile edit made on the account page persists across a reload and is stored by the API", async ({ page }) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "acct-profile")
  const user = await liveUserFixtureCreate(page, { label: "acct-profile", password })
  await accountSignIn(page, user, password)
  const api = await apiSessionOpen(context, user, password)

  const newName = `Edited ${context.runId.slice(-6)} Name`
  await page.goto("/account#profile")
  const profile = page.locator("#profile")
  const personal = profile.getByRole("region", { name: "Personal information", exact: true })
  await personal.getByRole("button", { name: "Edit: Personal information", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Edit profile", exact: true })
  await dialog.getByLabel("Display name", { exact: true }).fill(newName)
  await dialog.getByRole("button", { name: "Save changes" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText("Your profile was saved.")).toBeVisible()
  await expect(profile.getByText(newName, { exact: true }).first()).toBeVisible()

  await page.reload()
  await expect(page.locator("#profile").getByText(newName, { exact: true }).first()).toBeVisible()
  const me = await api.get("/me", meResponseSchema)
  expect(me.user.profile.displayName).toBe(newName)
  await liveSignOut(page)
})

test("a secondary email address is added and verified through the mailed link and then listed by the API", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "acct-email")
  const user = await liveUserFixtureCreate(page, { label: "acct-email", password })
  const secondary = e2eTestEmailCreate(`${user.userName}-second`)
  await accountSignIn(page, user, password)
  const api = await apiSessionOpen(context, user, password)

  await page.goto("/account#profile")
  const profile = page.locator("#profile")
  const emailSection = profile.getByRole("region", { name: "Email addresses", exact: true })
  await emailSection.getByRole("button", { name: "Manage: Email addresses", exact: true }).click()
  await emailSection.getByRole("button", { name: "Add email address", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("New email address").fill(secondary)
  const cursor = e2eMailSinkCursorRead()
  if (!cursor.success) throw new Error(cursor.errorMessage)
  await dialog.getByRole("button", { name: "Add email address", exact: true }).click()
  await expect(dialog.getByLabel("Verification token")).toBeVisible()

  const link = await e2eMailSinkLinkWait({ cursor: cursor.data, pathname: "/account", recipient: secondary })
  if (!link.success) throw new Error(link.errorMessage)
  // The mailed link lands on the account page and reopens the add dialog on its code step with the token filled in.
  await page.goto(link.data)
  const verifyDialog = page.getByRole("dialog")
  await expect(verifyDialog.getByLabel("Verification token")).not.toHaveValue("")
  await verifyDialog.getByRole("button", { name: "Verify email address", exact: true }).click()
  await expect(verifyDialog).toHaveCount(0)

  await page.goto("/account#profile")
  const list = page.locator("#profile").getByRole("region", { name: "Email addresses", exact: true })
  await list.getByRole("button", { name: "Manage: Email addresses", exact: true }).click()
  const row = page.getByRole("list", { name: "Email addresses", exact: true }).getByRole("listitem").filter({
    hasText: secondary,
  })
  await expect(row).toBeVisible()
  const emails = await api.get("/me/emails", emailsResponseSchema)
  expect(emails.items.find((item) => item.email === secondary)).toMatchObject({ isPrimary: false, verified: true })
  expect(emails.items.find((item) => item.email === user.email)).toMatchObject({ isPrimary: true })
  await liveSignOut(page)
})

test("changing the password in the account makes the old password fail and the new one sign in", async ({ page }) => {
  const context = e2eWorkflowContextCreate(page)
  const oldPassword = liveE2ePasswordCreate(context.runId, "acct-pw-old")
  const newPassword = liveE2ePasswordCreate(context.runId, "acct-pw-new")
  const user = await liveUserFixtureCreate(page, { label: "acct-pw", password: oldPassword })
  await accountSignIn(page, user, oldPassword)

  const screen = liveAccountPasswordScreen(page)
  await screen.open()
  await screen.fill({ currentPassword: oldPassword, newPassword })
  await screen.submit()
  await screen.expectChanged()
  await screen.close()

  // The API agrees: the old password is rejected and the new one authenticates.
  await expect(context.api.login(user.realmId, user.userName, oldPassword)).rejects.toThrow()
  await context.api.login(user.realmId, user.userName, newPassword)

  await liveSignOut(page)
  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, oldPassword)
  await login.expectInvalid()
  await login.signIn(user.userName, newPassword)
  await expect(page).toHaveURL(/\/account$/)
  await liveSignOut(page)
})

test("the sessions list shows the current and a second session, and revoking the other one signs it out", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "acct-sessions")
  const user = await liveUserFixtureCreate(page, { label: "acct-sessions", password })
  // The second session exists before the browser signs in, so the account page's first load already lists it.
  const other = await context.api.login(user.realmId, user.userName, password)
  await accountSignIn(page, user, password)
  const sessionsPath = `/realms/${encodeURIComponent(user.realmId)}/me/sessions`
  const before = await context.api.authenticatedJson(
    other,
    "GET",
    sessionsPath,
    undefined,
    sessionsResponseSchema,
    "liveAccount.sessionsBefore",
  )
  expect(before.items.filter((item) => !item.current)).toHaveLength(1)

  await page.goto("/account#devices-applications")
  const sessions = page
    .locator("#devices-applications")
    .getByRole("region", { name: "Sessions and devices", exact: true })
  await sessions.getByRole("button", { name: "Manage: Sessions and devices", exact: true }).click()
  const list = sessions.getByRole("list", { name: "Sessions and devices", exact: true })
  await expect(list.getByRole("listitem")).toHaveCount(2)
  await expect(list.getByText("Current session")).toHaveCount(1)
  await list.getByRole("button", { name: "Revoke session", exact: true }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Revoke session", exact: true }).click()
  await expect(list.getByRole("listitem")).toHaveCount(1)
  await expect(list.getByText("Current session")).toHaveCount(1)

  // The revoked session can no longer call the API; the browser session still can.
  await expect(
    context.api.authenticatedJson(other, "GET", sessionsPath, undefined, sessionsResponseSchema, "liveAccount.revoked"),
  ).rejects.toThrow()
  await page.reload()
  await expect(page).toHaveURL(/\/account#devices-applications$/)
  await liveSignOut(page)
})

test("an approved application appears in the consented applications and revoking it removes the consent", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "acct-consent")
  const user = await liveUserFixtureCreate(page, { label: "acct-consent", password })
  const client = await liveAccountConsentClientCreate({
    baseUrl: context.baseUrl,
    label: context.runId,
    realmId: user.realmId,
  })
  await accountSignIn(page, user, password)
  const api = await apiSessionOpen(context, user, password)

  // The relying party is not served here: the callback is answered by the test so the browser can finish the redirect.
  await page.route(`${new URL(client.redirectUri).origin}/**`, (route) =>
    route.fulfill({ body: "<html><body>callback</body></html>", contentType: "text/html" }),
  )
  await page.goto(client.authorizeUrl)
  await expect(page).toHaveURL(/\/consent\?interaction=/)
  await page.getByRole("button", { name: "Approve", exact: true }).click()
  await page.waitForURL((url) => url.searchParams.has("code"))
  expect(new URL(page.url()).origin).toBe(new URL(client.redirectUri).origin)

  const consents = await api.get("/me/consents", consentsResponseSchema)
  expect(consents.items.map((item) => item.clientId)).toContain(client.clientId)

  await page.goto("/account#access")
  const access = page.locator("#access")
  await access.getByRole("button", { name: "Manage: Application consents", exact: true }).click()
  const list = access.getByRole("list", { name: "Application consents", exact: true })
  const row = list.getByRole("listitem").filter({ hasText: client.clientId })
  await expect(row).toBeVisible()
  await row.getByRole("button", { name: "Revoke", exact: true }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Revoke", exact: true }).click()
  await expect(row).toHaveCount(0)

  const after = await api.get("/me/consents", consentsResponseSchema)
  expect(after.items.map((item) => item.clientId)).not.toContain(client.clientId)
})

test("an authenticator is enrolled and removed from the security page and the API reflects both", async ({ page }) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "acct-totp")
  const user = await liveUserFixtureCreate(page, { label: "acct-totp", password })
  await accountSignIn(page, user, password)
  const api = await apiSessionOpen(context, user, password)

  await page.goto("/account#security")
  const security = page.locator("#security")
  const authenticator = security.getByRole("region", { name: "Authenticator", exact: true })
  await authenticator.getByRole("button", { name: "Manage: Authenticator", exact: true }).click()
  await authenticator.getByRole("button", { name: "Add authenticator", exact: true }).click()
  const setup = page.getByRole("dialog", { name: "Finish authenticator setup", exact: true })
  const secret = (await setup.locator("code").first().innerText()).trim()
  expect(secret.length).toBeGreaterThan(15)
  const confirmation = liveTotpCodeCreate(secret)
  await setup.getByLabel("Verification code", { exact: true }).fill(confirmation.code)
  await setup.getByRole("button", { name: "Confirm", exact: true }).click()
  await expect(setup).toHaveCount(0)

  const enrolled = await api.get("/me/authentication-methods", methodsResponseSchema)
  expect(enrolled.totp.enrolled).toBe(true)

  await page.reload()
  await page
    .locator("#security")
    .getByRole("region", { name: "Authenticator", exact: true })
    .getByRole("button", { name: "Manage: Authenticator", exact: true })
    .click()
  const list = page.locator("#security").getByRole("list", { name: "Authenticators", exact: true })
  await expect(list.getByRole("listitem")).toHaveCount(1)
  await list.getByRole("button", { name: "Remove authenticator", exact: true }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove authenticator", exact: true }).click()
  // Removing a factor asks for a fresh code of that factor; the confirmation code's time step is already used.
  const stepUp = page.getByRole("dialog", { name: "Confirm this action", exact: true })
  await stepUp.getByLabel("Verification code", { exact: true }).fill(liveTotpCodeCreate(secret, confirmation.step).code)
  await stepUp.getByRole("button", { name: "Continue", exact: true }).click()
  await expect(list.getByRole("listitem")).toHaveText("Authenticator missing")

  const removed = await api.get("/me/authentication-methods", methodsResponseSchema)
  expect(removed.totp.enrolled).toBe(false)
  await liveSignOut(page)
})
