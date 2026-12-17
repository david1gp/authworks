import { expect, type Page } from "@playwright/test"
import { e2eMailSinkCodeWait } from "./harness/e2eMailSinkCodeWait.js"
import { e2eMailSinkCursorRead } from "./harness/e2eMailSinkCursorRead.js"
import { e2eTest as test } from "./harness/e2eTest.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveMfaScreen } from "./liveMfaScreen.js"
import { liveOrganizationMfaPolicyApply } from "./liveOrganizationMfaPolicyApply.js"
import { liveSignOut } from "./liveSignOut.js"
import { liveTotpEnrollApi } from "./liveTotpEnrollApi.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

// Zitadel login-UI acceptance parity (username-password-otp_email, passwordless email code, factor chooser).
// Scenarios already covered by liveTotpMfa, liveEmailOtpMfa, livePasskey and livePasswordLockout are not repeated.

// The organization login policy is shared by every dev-org sign-in in the run. A test that changes it
// registers its restore here so it also runs when the test fails or times out, before any other suite
// can sign in.
let policyRestore: (() => Promise<void>) | undefined

test.afterEach(async () => {
  const restore = policyRestore
  policyRestore = undefined
  if (restore !== undefined) await restore()
})

type Factor = "email_otp" | "passkey" | "totp"

async function policyRequire(
  context: ReturnType<typeof e2eWorkflowContextCreate>,
  realmId: string,
  factors: readonly Factor[],
): Promise<void> {
  const discovered = await context.api.discovery(context.organizationDomain)
  policyRestore = await liveOrganizationMfaPolicyApply({
    allowedFactors: factors,
    baseUrl: context.baseUrl,
    organizationId: discovered.organizationId,
    preferredFactorOrder: factors,
    realmId,
    requiredMfa: true,
  })
}

function mailCursorRead(): number {
  const cursor = e2eMailSinkCursorRead()
  if (!cursor.success) throw new Error(cursor.errorMessage)
  return cursor.data
}

async function mailCodeWait(cursor: number, recipient: string): Promise<string> {
  const code = await e2eMailSinkCodeWait({ cursor, recipient })
  if (!code.success) throw new Error(code.errorMessage)
  return code.data
}

function codeWrongCreate(code: string): string {
  return code === "000000" ? "000001" : "000000"
}

/** The server refuses a second code within this window; the UI shows a countdown until then. */
const resendCooldownTimeoutMs = 75_000

async function emailOtpStart(page: Page, email: string): Promise<void> {
  await page.goto("/login/email-otp?return_to=%2Faccount")
  await page.getByLabel("Email address", { exact: true }).fill(email)
  await page.getByRole("button", { name: "Send code", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible()
}

test("passwordless email code sign-in: a wrong code is refused and the mailed code signs the user in", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const user = await liveUserFixtureCreate(page, {
    label: "otp-login",
    password: liveE2ePasswordCreate(context.runId, "otp-login"),
  })

  const cursor = mailCursorRead()
  await emailOtpStart(page, user.email)
  const code = await mailCodeWait(cursor, user.email)

  await page.getByLabel("Verification code").fill(codeWrongCreate(code))
  await page.getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page.getByRole("alert")).toContainText("The code is incorrect or has expired.")
  await expect(page).toHaveURL(/\/login\/email-otp/)

  await page.getByLabel("Verification code").fill(code)
  await page.getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page).toHaveURL(/\/account$/)
  await page.goto("/account#profile")
  await expect(page.locator("#profile")).toContainText(user.userName)
  await liveSignOut(page)
})

test("passwordless email code sign-in: resend is blocked during the cooldown and the new code signs the user in", async ({
  page,
}) => {
  test.setTimeout(240_000)
  const context = e2eWorkflowContextCreate(page)
  const user = await liveUserFixtureCreate(page, {
    label: "otp-login-resend",
    password: liveE2ePasswordCreate(context.runId, "otp-login-resend"),
  })

  const firstCursor = mailCursorRead()
  await emailOtpStart(page, user.email)
  await mailCodeWait(firstCursor, user.email)

  const resend = page.getByRole("button", { name: "Send a new code", exact: true })
  await expect(resend).toBeDisabled()
  await expect(page.getByText(/Another code can be sent in \d+ seconds\./)).toBeVisible()
  await expect(resend).toBeEnabled({ timeout: resendCooldownTimeoutMs })

  const secondCursor = mailCursorRead()
  await resend.click()
  await expect(page.getByRole("status")).toContainText("A new code has been sent.")
  const secondCode = await mailCodeWait(secondCursor, user.email)

  // The newest mailed code must work.
  await page.getByLabel("Verification code").fill(secondCode)
  await page.getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page).toHaveURL(/\/account$/)
  await liveSignOut(page)
})

test("email code as the second factor: resend is blocked during the cooldown and the new code signs the user in", async ({
  page,
}) => {
  test.setTimeout(240_000)
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "mfa-email-resend")
  const user = await liveUserFixtureCreate(page, { label: "mfa-email-resend", password })
  await policyRequire(context, user.realmId, ["email_otp"])

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, password)
  const mfa = liveMfaScreen(page)
  await mfa.expectFactors()
  await mfa.chooseEmailCode()
  const firstCursor = mailCursorRead()
  await mfa.sendCode()
  await mailCodeWait(firstCursor, user.email)

  const resend = page.getByRole("button", { name: /^Resend/ })
  await expect(resend).toBeDisabled()
  await expect(resend).toContainText(/Resend in \d+ seconds/)
  await expect(resend).toBeEnabled({ timeout: resendCooldownTimeoutMs })
  await expect(resend).toHaveText("Resend code")

  const secondCursor = mailCursorRead()
  await resend.click()
  await expect(page.getByRole("status")).toContainText("A new verification code was sent to your email address.")
  const secondCode = await mailCodeWait(secondCursor, user.email)
  await mfa.enterCode(secondCode)
  await mfa.submit()
  await expect(page).toHaveURL(/\/account$/)
  await liveSignOut(page)
})

test("a user with an authenticator lists the authenticator and email code in the factor chooser and can go back to it from either challenge", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "mfa-chooser")
  const user = await liveUserFixtureCreate(page, { label: "mfa-chooser", password })
  await liveTotpEnrollApi(context, user)
  await policyRequire(context, user.realmId, ["passkey", "totp", "email_otp"])

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, password)
  await expect(page).toHaveURL(/\/login\/mfa/)
  const totp = page.getByRole("button", { name: /^Authenticator app\b/ })
  const email = page.getByRole("button", { name: /^Email code\b/ })
  await expect(totp).toBeVisible()
  await expect(email).toBeVisible()

  await totp.click()
  await expect(page.getByLabel("Verification code", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Back to 2-step choices" }).click()
  await expect(totp).toBeVisible()
  await expect(email).toBeVisible()

  await email.click()
  await expect(page.getByRole("button", { name: "Send code", exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Back to 2-step choices" }).click()
  await expect(totp).toBeVisible()
  await expect(email).toBeVisible()
})

async function passwordSignIn(page: Page, userName: string, password: string): Promise<void> {
  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(userName, password)
  await expect(page).toHaveURL(/\/account$/)
}

test("a signed-in account is offered as a recent account on the sign-in page, selecting it resumes the session, and sign-out removes it", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "recent")
  const user = await liveUserFixtureCreate(page, { label: "recent", password })

  await passwordSignIn(page, user.userName, password)
  await page.goto("/login?return_to=%2Faccount")
  const recent = page.getByRole("button", { name: user.userName })
  await expect(recent).toBeVisible()
  await recent.click()
  await expect(page).toHaveURL(/\/account$/)
  await page.goto("/account#profile")
  await expect(page.locator("#profile")).toContainText(user.userName)
  await liveSignOut(page)

  // Signing out revokes the session: the account is no longer offered and the account page needs a new sign-in.
  await page.goto("/login?return_to=%2Faccount")
  await expect(page.getByRole("button", { name: "Sign in with password" }).first()).toBeVisible()
  await expect(page.getByRole("button", { name: user.userName })).toHaveCount(0)
  await page.goto("/account")
  await expect(page).toHaveURL(/\/login/)
})

test("revoking another browser's session from the account page signs that browser out while the current session stays", async ({
  browser,
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "revoke-other")
  const user = await liveUserFixtureCreate(page, { label: "revoke-other", password })

  await passwordSignIn(page, user.userName, password)
  const otherContext = await browser.newContext({
    baseURL: context.baseUrl,
    extraHTTPHeaders: { "x-forwarded-for": "10.77.12.34" },
  })
  const otherPage = await otherContext.newPage()
  try {
    await passwordSignIn(otherPage, user.userName, password)

    await page.goto("/account#devices-applications")
    // The account page reuses its first session lookup; reload so the other browser's session is listed.
    await page.reload()
    await page
      .locator("#devices-applications")
      .getByRole("button", { name: "Manage: Sessions and devices", exact: true })
      .click()
    const rows = page.getByRole("list", { name: "Sessions and devices" }).getByRole("listitem")
    await expect(rows.filter({ hasText: "Current session" })).toHaveCount(1)
    const others = rows.filter({ hasNotText: "Current session" })
    await expect(others).toHaveCount(1)
    await others.first().getByRole("button", { name: "Revoke session", exact: true }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Revoke session", exact: true }).click()
    await expect(others).toHaveCount(0)

    await otherPage.goto("/account")
    await expect(otherPage).toHaveURL(/\/login/)
    await page.reload()
    await expect(page).toHaveURL(/\/account/)
    await liveSignOut(page)
  } finally {
    await otherContext.close()
  }
})
