import { expect } from "@playwright/test"
import { e2eMailSinkCursorRead } from "./harness/e2eMailSinkCursorRead.js"
import { e2eMailSinkLinkWait } from "./harness/e2eMailSinkLinkWait.js"
import { e2eTest as test } from "./harness/e2eTest.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveRecoveryRequestScreen } from "./liveRecoveryRequestScreen.js"
import { liveRecoveryResetScreen } from "./liveRecoveryResetScreen.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

const resetPathname = "/login/password/reset"
const invalidLinkMessage = "This password reset link is invalid or has expired."

test("requesting a reset link again issues a working link; the earlier link and a consumed link are rejected", async ({
  page,
}) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const oldPassword = liveE2ePasswordCreate(runId, "resend-old")
  const newPassword = liveE2ePasswordCreate(runId, "resend-new")
  const unusedPassword = liveE2ePasswordCreate(runId, "resend-unused")
  const user = await liveUserFixtureCreate(page, { label: "reset-resend", password: oldPassword })
  const recoveryRequest = liveRecoveryRequestScreen(page)
  const reset = liveRecoveryResetScreen(page)

  await recoveryRequest.openFromSignIn()
  const firstCursor = e2eMailSinkCursorRead()
  if (!firstCursor.success) throw new Error(firstCursor.errorMessage)
  await recoveryRequest.request(user.email)
  await recoveryRequest.expectSent()
  const first = await e2eMailSinkLinkWait({ cursor: firstCursor.data, pathname: resetPathname, recipient: user.email })
  if (!first.success) throw new Error(first.errorMessage)

  await recoveryRequest.openFromSignIn()
  const secondCursor = e2eMailSinkCursorRead()
  if (!secondCursor.success) throw new Error(secondCursor.errorMessage)
  await recoveryRequest.request(user.email)
  await recoveryRequest.expectSent()
  const second = await e2eMailSinkLinkWait({
    cursor: secondCursor.data,
    pathname: resetPathname,
    recipient: user.email,
  })
  if (!second.success) throw new Error(second.errorMessage)
  expect(second.data).not.toBe(first.data)

  // A new request supersedes the previous link.
  await reset.openLink(first.data)
  await reset.expectChoosePassword()
  await reset.setPassword(unusedPassword, unusedPassword)
  await reset.submit()
  await reset.expectInvalidLink(invalidLinkMessage)

  await reset.openLink(second.data)
  await reset.expectChoosePassword()
  await reset.setPassword(newPassword, newPassword)
  await reset.submit()
  await reset.expectComplete()

  // The consumed link cannot be used again, and it did not change the password a second time.
  await reset.openLink(second.data)
  await reset.expectChoosePassword()
  await reset.setPassword(unusedPassword, unusedPassword)
  await reset.submit()
  await reset.expectInvalidLink(invalidLinkMessage)

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, unusedPassword)
  await login.expectInvalid()
  await login.open()
  await login.signIn(user.userName, newPassword)
  await expect(page).toHaveURL(/\/account$/)
})
