import { expect } from "@playwright/test"
import * as v from "valibot"
import { e2eMailSinkCursorRead } from "./harness/e2eMailSinkCursorRead.js"
import { e2eMailSinkLinkWait } from "./harness/e2eMailSinkLinkWait.js"
import { e2eTest as test } from "./harness/e2eTest.js"
import { e2eTestEmailCreate } from "./harness/e2eTestEmailCreate.js"
import { liveAccountPasswordScreen } from "./liveAccountPasswordScreen.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLinkTokenReplace } from "./liveLinkTokenReplace.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveOrganizationRegistrationPolicyApply } from "./liveOrganizationRegistrationPolicyApply.js"
import { liveRecoveryRequestScreen } from "./liveRecoveryRequestScreen.js"
import { liveRecoveryResetScreen } from "./liveRecoveryResetScreen.js"
import { liveRegisterScreen } from "./liveRegisterScreen.js"
import { liveSignOut } from "./liveSignOut.js"
import { liveTestUserNameCreate } from "./liveTestUserNameCreate.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { liveVerifyEmailScreen } from "./liveVerifyEmailScreen.js"
import { e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

// Zitadel login-UI acceptance parity (username-password*.spec.ts, register.spec.ts, email-verify.spec.ts) for the
// scenarios the other live specs do not already cover.

const garbageToken = "A".repeat(43)
const errorBodySchema = v.looseObject({ error: v.optional(v.looseObject({ code: v.optional(v.string()) })) })

test("an account holder changes the password in the account: a weak password is refused, then after sign-out only the new password works", async ({
  page,
}) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const oldPassword = liveE2ePasswordCreate(runId, "account-old")
  const newPassword = liveE2ePasswordCreate(runId, "account-new")
  const user = await liveUserFixtureCreate(page, { label: "account-change", password: oldPassword })
  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, oldPassword)
  await expect(page).toHaveURL(/\/account$/)

  const account = liveAccountPasswordScreen(page)
  await account.open()

  // The confirmation must match before any request is made.
  const changeRequests: string[] = []
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/me/password"))
      changeRequests.push(request.url())
  })
  await account.fill({ confirmPassword: `${newPassword}-other`, currentPassword: oldPassword, newPassword })
  await account.submit()
  await expect(account.dialog.getByText("The new passwords do not match.")).toBeVisible()
  expect(changeRequests).toEqual([])

  // A password below the realm policy minimum (12 characters) is refused by the form itself with the
  // rule-specific message, before any request is made, and leaves the dialog open.
  await account.fill({ currentPassword: oldPassword, newPassword: "Too-short-1" })
  await account.submit()
  await expect(account.dialog.getByRole("alert")).toContainText("The password must contain at least 12 characters.")
  expect(changeRequests).toEqual([])

  await account.fill({ currentPassword: oldPassword, newPassword })
  await account.submit()
  await account.expectChanged()
  await account.close()

  await liveSignOut(page)
  await login.open()
  await login.signIn(user.userName, oldPassword)
  await login.expectInvalid()
  await login.open()
  await login.signIn(user.userName, newPassword)
  await expect(page).toHaveURL(/\/account$/)
})

test("a password set by an administrator must meet the realm policy; a compliant one signs in", async ({ page }) => {
  const context = e2eWorkflowContextCreate(page)
  const initialPassword = liveE2ePasswordCreate(context.runId, "admin-set-initial")
  const adminSetPassword = liveE2ePasswordCreate(context.runId, "admin-set-new")
  const user = await liveUserFixtureCreate(page, { label: "admin-set", password: initialPassword })
  const session = await context.api.login(user.realmId, context.serviceUsername, context.servicePassword)
  const passwordPath = `/realms/${encodeURIComponent(user.realmId)}/users/${encodeURIComponent(user.userId)}/password`

  await expect(
    context.api.authenticatedJson(
      session,
      "PUT",
      passwordPath,
      { password: "Too-short-1" },
      v.looseObject({}),
      "zitadelParityPassword.adminSetWeak",
    ),
  ).rejects.toThrow("passwords.invalid")
  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, initialPassword)
  await expect(page).toHaveURL(/\/account$/)
  await liveSignOut(page)

  await context.api.authenticatedJson(
    session,
    "PUT",
    passwordPath,
    { password: adminSetPassword },
    v.looseObject({}),
    "zitadelParityPassword.adminSetCompliant",
  )
  await login.open()
  await login.signIn(user.userName, initialPassword)
  await login.expectInvalid()
  await login.open()
  await login.signIn(user.userName, adminSetPassword)
  await expect(page).toHaveURL(/\/account$/)
})

test("a verified account signs in with its email address as well as its username", async ({ page }) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const password = liveE2ePasswordCreate(runId, "email-login")
  const user = await liveUserFixtureCreate(page, { label: "email-login", password })
  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.email, "Wrong Password 123!")
  await login.expectInvalid()
  await login.signIn(user.email, password)
  await expect(page).toHaveURL(/\/account$/)
})

test("registering with different confirmation passwords is refused by the form without a request", async ({ page }) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const userName = liveTestUserNameCreate(runId, "mismatch")
  const email = e2eTestEmailCreate(userName)
  const password = liveE2ePasswordCreate(runId, "mismatch")
  const register = liveRegisterScreen(page)
  await register.open()
  const registerRequests: string[] = []
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/password/register"))
      registerRequests.push(request.url())
  })
  await register.fill({
    confirmPassword: `${password}-other`,
    displayName: "Live Mismatch",
    email,
    password,
    userName,
  })
  await register.submit()
  await register.expectValidation("The passwords do not match.")
  expect(registerRequests).toEqual([])
})

test("registering with an address or username of a verified account is answered like a new registration but never changes that account", async ({
  page,
}) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const ownerPassword = liveE2ePasswordCreate(runId, "dup-owner")
  const intruderPassword = liveE2ePasswordCreate(runId, "dup-intruder")
  const owner = await liveUserFixtureCreate(page, { label: "dup-owner", password: ownerPassword })
  const register = liveRegisterScreen(page)
  const login = liveLoginScreen(page)

  // Same email address, new username.
  const emailIntruderName = liveTestUserNameCreate(runId, "dup-email")
  await register.open()
  await register.fill({
    confirmPassword: intruderPassword,
    displayName: "Live Duplicate Email",
    email: owner.email,
    password: intruderPassword,
    userName: emailIntruderName,
  })
  await register.submit()
  await register.expectCheckYourMail()

  // Same username, new email address.
  const nameIntruderEmail = e2eTestEmailCreate(liveTestUserNameCreate(runId, "dup-name"))
  await register.open()
  await register.fill({
    confirmPassword: intruderPassword,
    displayName: "Live Duplicate Name",
    email: nameIntruderEmail,
    password: intruderPassword,
    userName: owner.userName,
  })
  await register.submit()
  await register.expectCheckYourMail()

  // Neither attempt created a usable account or replaced the owner's password.
  await login.open()
  await login.signIn(owner.userName, intruderPassword)
  await login.expectInvalid()
  await login.signIn(owner.email, intruderPassword)
  await login.expectInvalid()
  await login.signIn(emailIntruderName, intruderPassword)
  await login.expectInvalid()
  await login.signIn(nameIntruderEmail, intruderPassword)
  await login.expectInvalid()
  await login.signIn(owner.userName, ownerPassword)
  await expect(page).toHaveURL(/\/account$/)
})

test("with registration disabled by the organization policy the sign-in offers no registration and the server refuses it", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const discovered = await context.api.discovery(context.organizationDomain)
  const userName = liveTestUserNameCreate(context.runId, "register-disabled")
  const email = e2eTestEmailCreate(userName)
  const password = liveE2ePasswordCreate(context.runId, "register-disabled")
  const createAccount = page.getByRole("button", { name: "Create an account", exact: true })

  await page.goto("/login")
  await expect(createAccount).toBeVisible()

  await liveOrganizationRegistrationPolicyApply(
    {
      allowRegistration: false,
      baseUrl: context.baseUrl,
      organizationId: discovered.organizationId,
      realmId: discovered.realmId,
    },
    async () => {
      await page.goto("/login")
      await expect(page.getByRole("heading", { name: "Choose a method", exact: true })).toBeVisible()
      await expect(createAccount).toHaveCount(0)

      // Opening the registration screen directly falls back to the sign-in chooser.
      await page.goto("/login/register")
      await expect(page).not.toHaveURL(/\/login\/register$/)
      await expect(page.getByRole("heading", { name: "Choose a method", exact: true })).toBeVisible()
      await expect(page.getByLabel("Full name", { exact: true })).toHaveCount(0)

      const response = await page.request.post(`${context.baseUrl}/realms/${discovered.realmId}/password/register`, {
        data: {
          email,
          organizationId: discovered.organizationId,
          password,
          profile: { displayName: "Live Register Disabled" },
          userName,
        },
        headers: { origin: context.baseUrl },
      })
      expect(response.ok()).toBe(false)
      const body = v.parse(errorBodySchema, await response.json())
      expect(body.error?.code).toBe("passwords.forbidden")
    },
  )

  // The policy is restored: the registration offer is back.
  await page.goto("/login")
  await expect(createAccount).toBeVisible()
})

test("a password reset link with an unknown token is refused and changes no password", async ({ page }) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const oldPassword = liveE2ePasswordCreate(runId, "reset-bad-old")
  const unusedPassword = liveE2ePasswordCreate(runId, "reset-bad-unused")
  const user = await liveUserFixtureCreate(page, { label: "reset-bad", password: oldPassword })
  const recoveryRequest = liveRecoveryRequestScreen(page)
  const reset = liveRecoveryResetScreen(page)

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

  await reset.openLink(liveLinkTokenReplace(link.data, garbageToken))
  await reset.expectChoosePassword()
  await reset.setPassword(unusedPassword, unusedPassword)
  await reset.submit()
  await reset.expectInvalidLink("This password reset link is invalid or has expired.")

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, unusedPassword)
  await login.expectInvalid()
  await login.signIn(user.userName, oldPassword)
  await expect(page).toHaveURL(/\/account$/)
})

test("an email verification link with an unknown or missing token never verifies the account", async ({ page }) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const userName = liveTestUserNameCreate(runId, "verify-bad")
  const email = e2eTestEmailCreate(userName)
  const password = liveE2ePasswordCreate(runId, "verify-bad")
  const register = liveRegisterScreen(page)
  const verify = liveVerifyEmailScreen(page)
  await register.open()
  const cursor = e2eMailSinkCursorRead()
  if (!cursor.success) throw new Error(cursor.errorMessage)
  await register.fill({ confirmPassword: password, displayName: "Live Verify Bad", email, password, userName })
  await register.submit()
  await register.expectCheckYourMail()
  const link = await e2eMailSinkLinkWait({ cursor: cursor.data, pathname: "/login/verify-email", recipient: email })
  if (!link.success) throw new Error(link.errorMessage)

  await verify.openLink(liveLinkTokenReplace(link.data, garbageToken))
  await verify.confirm()
  await verify.expectRejected("This verification link is invalid or has expired.")

  await verify.openLink(liveLinkTokenReplace(link.data, undefined))
  await verify.confirm()
  await verify.expectRejected("Open the complete link from your email to continue.")

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(userName, password)
  await login.expectInvalid()

  // The genuine link still works afterwards.
  await verify.openLink(link.data)
  await verify.confirm()
  await verify.expectConfirmed()
  await login.open()
  await login.signIn(userName, password)
  await expect(page).toHaveURL(/\/account$/)
})
