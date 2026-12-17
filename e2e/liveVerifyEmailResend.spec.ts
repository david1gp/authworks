import { expect } from "@playwright/test"
import { e2eMailSinkCursorRead } from "./harness/e2eMailSinkCursorRead.js"
import { e2eMailSinkLinkWait } from "./harness/e2eMailSinkLinkWait.js"
import { e2eTest as test } from "./harness/e2eTest.js"
import { e2eTestEmailCreate } from "./harness/e2eTestEmailCreate.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveRegisterScreen } from "./liveRegisterScreen.js"
import { liveTestUserNameCreate } from "./liveTestUserNameCreate.js"
import { liveVerifyEmailScreen } from "./liveVerifyEmailScreen.js"
import { e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

const verifyPathname = "/login/verify-email"
// The verify screen shows the server's refusal for an unknown, superseded, or already used token.
const invalidTokenMessage = "This verification link is invalid or has expired."

function linkTokenTamper(link: string): string {
  const url = new URL(link)
  const token = url.searchParams.get("token") ?? ""
  url.searchParams.set("token", `${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`)
  return url.toString()
}

test("registering again with the same address resends the verification mail; the newest link verifies, older, tampered and used links are rejected", async ({
  page,
}) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const userName = liveTestUserNameCreate(runId, "verify-resend")
  const email = e2eTestEmailCreate(userName)
  const password = liveE2ePasswordCreate(runId, "verify-resend")
  const input = { confirmPassword: password, displayName: "Live Verify Resend", email, password, userName }
  const register = liveRegisterScreen(page)
  const verify = liveVerifyEmailScreen(page)

  await register.open()
  const firstCursor = e2eMailSinkCursorRead()
  if (!firstCursor.success) throw new Error(firstCursor.errorMessage)
  await register.fill(input)
  await register.submit()
  await register.expectCheckYourMail()
  const first = await e2eMailSinkLinkWait({ cursor: firstCursor.data, pathname: verifyPathname, recipient: email })
  if (!first.success) throw new Error(first.errorMessage)

  // There is no resend button: the resend path is submitting the registration again for the unverified address.
  await register.open()
  const secondCursor = e2eMailSinkCursorRead()
  if (!secondCursor.success) throw new Error(secondCursor.errorMessage)
  await register.fill(input)
  await register.submit()
  await register.expectCheckYourMail()
  const second = await e2eMailSinkLinkWait({ cursor: secondCursor.data, pathname: verifyPathname, recipient: email })
  if (!second.success) throw new Error(second.errorMessage)
  expect(second.data).not.toBe(first.data)

  // The server supersedes earlier verification tokens when a new one is issued.
  await verify.openLink(first.data)
  await verify.confirm()
  await verify.expectRejected(invalidTokenMessage)

  await verify.openLink(linkTokenTamper(second.data))
  await verify.confirm()
  await verify.expectRejected(invalidTokenMessage)

  // The account is still unverified: sign-in gives the generic refusal.
  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(userName, password)
  await login.expectInvalid()

  await verify.openLink(second.data)
  await verify.confirm()
  await verify.expectConfirmed()

  await verify.openLink(second.data)
  await verify.confirm()
  await verify.expectRejected(invalidTokenMessage)

  await login.open()
  await login.signIn(userName, password)
  await expect(page).toHaveURL(/\/account$/)
})
