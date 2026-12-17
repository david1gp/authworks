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

test("registration sends a verification link; the verified account signs in and keeps its session", async ({
  page,
}) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const userName = liveTestUserNameCreate(runId, "register")
  const email = e2eTestEmailCreate(userName)
  const password = liveE2ePasswordCreate(runId, "register")
  const register = liveRegisterScreen(page)
  await register.open()
  const cursor = e2eMailSinkCursorRead()
  if (!cursor.success) throw new Error(cursor.errorMessage)

  await register.fill({ confirmPassword: password, displayName: "Live Register", email, password, userName })
  await register.submit()
  await register.expectCheckYourMail()

  const link = await e2eMailSinkLinkWait({ cursor: cursor.data, pathname: "/login/verify-email", recipient: email })
  if (!link.success) throw new Error(link.errorMessage)
  const verify = liveVerifyEmailScreen(page)
  await verify.openLink(link.data)
  await verify.confirm()
  await verify.expectConfirmed()

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(userName, password)
  await expect(page).toHaveURL(/\/account$/)
  await page.reload()
  await expect(page).toHaveURL(/\/account$/)
})

test("sign-in is refused with the generic message until the registered email address is verified", async ({ page }) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const userName = liveTestUserNameCreate(runId, "unverified")
  const email = e2eTestEmailCreate(userName)
  const password = liveE2ePasswordCreate(runId, "unverified")
  const register = liveRegisterScreen(page)
  await register.open()
  await register.fill({ confirmPassword: password, displayName: "Live Unverified", email, password, userName })
  await register.submit()
  await register.expectCheckYourMail()

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(userName, password)
  await login.expectInvalid()
})

test("a password below the policy minimum is rejected by the form without a request, and by the server", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const userName = liveTestUserNameCreate(context.runId, "short-password")
  const email = e2eTestEmailCreate(userName)
  const shortPassword = "Too-short-1"
  const register = liveRegisterScreen(page)
  await register.open()
  const registerRequests: string[] = []
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/password/register"))
      registerRequests.push(request.url())
  })

  await register.fill({
    confirmPassword: shortPassword,
    displayName: "Live Short Password",
    email,
    password: shortPassword,
    userName,
  })
  await register.submit()
  await register.expectValidation("The password must contain at least 12 characters.")
  expect(registerRequests).toEqual([])

  const discovered = await context.api.discovery(context.organizationDomain)
  const response = await page.request.post(`${context.baseUrl}/realms/${discovered.realmId}/password/register`, {
    data: { email, password: shortPassword, profile: { displayName: "Live Short Password" }, userName },
    headers: { origin: context.baseUrl },
  })
  expect(response.ok()).toBe(false)
  const body = (await response.json()) as { error?: { code?: string } }
  expect(body.error?.code).toBe("passwords.invalid")
})
