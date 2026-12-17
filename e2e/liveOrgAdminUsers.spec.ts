import { expect, type Page } from "@playwright/test"
import * as v from "valibot"
import { e2eTest as test } from "./harness/e2eTest.js"
import { e2eTestEmailCreate } from "./harness/e2eTestEmailCreate.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveOrgAdminSignIn } from "./liveOrgAdminSignIn.js"
import { liveOrgAdminUserScreen } from "./liveOrgAdminUserScreen.js"
import { liveTestUserNameCreate } from "./liveTestUserNameCreate.js"
import { e2eWorkflowContextCreate, e2eWorkflowEntityRecord } from "./workflows/shared/e2eWorkflowContextCreate.js"

/** A user's own browser: a separate context, so the administrator's session never masks the sign-in result. */
async function userPageOpen(
  browser: import("@playwright/test").Browser,
  options: { readonly baseURL: string | undefined; readonly extraHTTPHeaders: Record<string, string> | undefined },
): Promise<Page> {
  const context = await browser.newContext({ baseURL: options.baseURL, extraHTTPHeaders: options.extraHTTPHeaders })
  return context.newPage()
}

test("an administrator creates a user in the console, enables it, and the user signs in; suspend, deactivate, lock, and delete each stop the sign-in", async ({
  baseURL,
  browser,
  extraHTTPHeaders,
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const discovered = await context.api.discovery(context.organizationDomain)
  const password = liveE2ePasswordCreate(context.runId, "console-user")
  const userName = liveTestUserNameCreate(context.runId, "console-user")
  const email = e2eTestEmailCreate(userName)

  const slug = await liveOrgAdminSignIn(page, { password: context.servicePassword, username: context.serviceUsername })
  const admin = liveOrgAdminUserScreen(page, slug)

  // Create: the new user is a not-yet-active, unverified, password-less member of the organization.
  const userId = await admin.create({ email, firstName: "Console", lastName: "Created", userName })
  e2eWorkflowEntityRecord(context.checkpointPath, {
    createdAt: new Date().toISOString(),
    id: userId,
    kind: "user",
    name: userName,
  })
  await admin.open(userId)
  await admin.expectState("Initial")
  await expect(page.getByText(email, { exact: true }).first()).toBeVisible()

  const userPage = await userPageOpen(browser, { baseURL, extraHTTPHeaders })
  const userLogin = liveLoginScreen(userPage)
  const expectSignInRefused = async (): Promise<void> => {
    await userPage.context().clearCookies()
    await userLogin.open()
    await userLogin.signIn(userName, password)
    await userLogin.expectInvalid()
  }
  const expectSignInWorks = async (): Promise<void> => {
    await userPage.context().clearCookies()
    await userLogin.open()
    await userLogin.signIn(userName, password)
    await expect(userPage).toHaveURL(/\/account$/)
    await expect(userPage.getByText(userName).first()).toBeVisible()
  }

  // Enable: password, verified email, activation; before that the sign-in is refused.
  await admin.setPassword(password)
  await expectSignInRefused()
  await admin.markEmailVerified()
  await admin.activate("Reactivate user")
  await admin.expectState("Active")
  await expectSignInWorks()

  // Suspend refuses the sign-in; reactivating restores it.
  await admin.open(userId)
  await admin.suspend()
  await admin.expectState("Suspended")
  await expectSignInRefused()
  await admin.activate("Reactivate user")
  await admin.expectState("Active")
  await expectSignInWorks()

  // Deactivate refuses the sign-in; reactivating restores it.
  await admin.deactivate()
  await admin.expectState("Inactive")
  await expectSignInRefused()
  await admin.activate("Reactivate user")
  await admin.expectState("Active")
  await expectSignInWorks()

  // A locked user (the state a failed-attempt lockout sets) is refused until an administrator unlocks it.
  const service = await context.api.login(discovered.realmId, context.serviceUsername, context.servicePassword)
  await context.api.authenticatedJson(
    service,
    "POST",
    `/realms/${encodeURIComponent(discovered.realmId)}/users/${encodeURIComponent(userId)}/lifecycle`,
    { state: "locked" },
    v.looseObject({}),
    "liveOrgAdminUsers.lock",
  )
  await admin.open(userId)
  await admin.expectState("Locked")
  await expectSignInRefused()
  await admin.activate("Unlock user")
  await admin.expectState("Active")
  await expectSignInWorks()

  // Delete: confirmed by typing the username; the user leaves the list and can no longer sign in.
  await admin.open(userId)
  await admin.remove(userName)
  await page.waitForURL(/\/orgs\/[^/]+\/users(?:\?.*)?$/, { timeout: 30_000 })
  await expect(page.locator(`[data-entity-id="${userId}"]`)).toHaveCount(0)
  await expectSignInRefused()
  await userPage.context().close()
})
