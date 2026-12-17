import { expect } from "@playwright/test"
import { e2eMailSinkCursorRead } from "./harness/e2eMailSinkCursorRead.js"
import { e2eMailSinkLinkWait } from "./harness/e2eMailSinkLinkWait.js"
import { e2eTest as test } from "./harness/e2eTest.js"
import { e2eTestEmailCreate } from "./harness/e2eTestEmailCreate.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveRecoveryRequestScreen } from "./liveRecoveryRequestScreen.js"
import { liveRecoveryResetScreen } from "./liveRecoveryResetScreen.js"
import { liveTestUserNameCreate } from "./liveTestUserNameCreate.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

test("a reset link from the mail sink sets a new password; the old password stops working", async ({ page }) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const oldPassword = liveE2ePasswordCreate(runId, "reset-old")
  const newPassword = liveE2ePasswordCreate(runId, "reset-new")
  const user = await liveUserFixtureCreate(page, { label: "reset", password: oldPassword })

  const recoveryRequest = liveRecoveryRequestScreen(page)
  await recoveryRequest.openFromSignIn()
  const cursor = e2eMailSinkCursorRead()
  if (!cursor.success) throw new Error(cursor.errorMessage)
  await recoveryRequest.request(user.email)
  await recoveryRequest.expectSent()

  const link = await e2eMailSinkLinkWait({
    cursor: cursor.data,
    pathname: "/login/password/reset",
    recipient: user.email,
  })
  if (!link.success) throw new Error(link.errorMessage)
  const reset = liveRecoveryResetScreen(page)
  await reset.openLink(link.data)
  await reset.expectChoosePassword()

  await reset.setPassword("too-short-1", "too-short-1")
  await reset.submit()
  await reset.expectValidation("The password must contain at least 12 characters.")

  await reset.setPassword(newPassword, newPassword)
  await reset.submit()
  await reset.expectComplete()

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, oldPassword)
  await login.expectInvalid()

  await login.open()
  await login.signIn(user.userName, newPassword)
  await expect(page).toHaveURL(/\/account$/)
})

test("password recovery for an address without an account shows the same confirmation", async ({ page }) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const unknownEmail = e2eTestEmailCreate(liveTestUserNameCreate(runId, "recovery-unknown"))
  const recoveryRequest = liveRecoveryRequestScreen(page)
  await recoveryRequest.openFromSignIn()
  await recoveryRequest.request(unknownEmail)
  await recoveryRequest.expectSent()
})
