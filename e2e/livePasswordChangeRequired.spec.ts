import { expect } from "@playwright/test"
import { e2eTest as test } from "./harness/e2eTest.js"
import { liveChangePasswordScreen } from "./liveChangePasswordScreen.js"
import { liveDevSystemClientCreate } from "./liveDevSystemClientCreate.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveSignOut } from "./liveSignOut.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

test("a user who must change the password signs in only after a valid new password; the old password stops working", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const temporaryPassword = liveE2ePasswordCreate(context.runId, "forced-temporary")
  const newPassword = liveE2ePasswordCreate(context.runId, "forced-new")
  const user = await liveUserFixtureCreate(page, { label: "forced-change", password: temporaryPassword })

  const system = liveDevSystemClientCreate(context.baseUrl)
  const flagged = await system.passwords.passwordCredentialReplace(user.realmId, user.userId, {
    password: temporaryPassword,
    passwordChangeRequired: true,
  })
  if (!flagged.success) throw new Error(flagged.errorMessage)

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, temporaryPassword)
  const change = liveChangePasswordScreen(page)
  await change.expectVisible()

  await change.fill({ currentPassword: temporaryPassword, newPassword: "Too-short-1" })
  await change.submit()
  await change.expectValidation("The password must contain at least 12 characters.")

  await change.fill({ currentPassword: temporaryPassword, newPassword })
  await change.submit()
  await expect(page).toHaveURL(/\/account$/)

  await liveSignOut(page)
  await login.open()
  await login.signIn(user.userName, temporaryPassword)
  await login.expectInvalid()

  await login.open()
  await login.signIn(user.userName, newPassword)
  await expect(page).toHaveURL(/\/account$/)
})
