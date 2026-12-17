import { expect, type Page } from "@playwright/test"
import { e2eMailSinkCodeWait } from "./harness/e2eMailSinkCodeWait.js"
import { e2eMailSinkCursorRead } from "./harness/e2eMailSinkCursorRead.js"
import { e2eTest as test } from "./harness/e2eTest.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveMfaScreen } from "./liveMfaScreen.js"
import { liveOrganizationMfaPolicyApply } from "./liveOrganizationMfaPolicyApply.js"
import { liveSignOut } from "./liveSignOut.js"
import { liveTotpCodeCreate, liveTotpWrongCodeCreate } from "./liveTotpCodeCreate.js"
import { liveTotpEnrollApi } from "./liveTotpEnrollApi.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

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

function totpFactor(page: Page) {
  // The factor button's accessible name includes its description, so match the label as a prefix.
  return page.getByRole("button", { name: /^Authenticator app\b/ })
}

async function totpCodeSubmit(page: Page, code: string): Promise<void> {
  await page.getByLabel("Verification code", { exact: true }).fill(code)
  await page.getByRole("button", { name: "Verify", exact: true }).click()
}

test("with TOTP required as the second factor, the authenticator code after the password signs the user in", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "totp-login")
  const user = await liveUserFixtureCreate(page, { label: "totp-login", password })
  const totp = await liveTotpEnrollApi(context, user)
  await policyRequire(context, user.realmId, ["passkey", "totp", "email_otp"])

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, password)
  await expect(page).toHaveURL(/\/login\/mfa/)
  await liveMfaScreen(page).expectFactors()
  await totpFactor(page).click()

  await expect(page.getByLabel("Verification code", { exact: true })).toBeVisible()
  await totpCodeSubmit(page, liveTotpCodeCreate(totp.secret, totp.step).code)
  await expect(page).toHaveURL(/\/account$/)
  await liveSignOut(page)
})

test("a wrong authenticator code is refused with a localized error on the MFA screen and the correct code then works", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "totp-wrong")
  const user = await liveUserFixtureCreate(page, { label: "totp-wrong", password })
  const totp = await liveTotpEnrollApi(context, user)
  await policyRequire(context, user.realmId, ["passkey", "totp", "email_otp"])

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, password)
  await expect(page).toHaveURL(/\/login\/mfa/)
  await totpFactor(page).click()
  await totpCodeSubmit(page, liveTotpWrongCodeCreate(totp.secret))
  await expect(page.getByRole("alert")).toContainText("The code is incorrect or has expired.")
  await expect(page).toHaveURL(/\/login\/mfa/)
  await expect(page.getByLabel("Verification code", { exact: true })).toBeVisible()

  await totpCodeSubmit(page, liveTotpCodeCreate(totp.secret, totp.step).code)
  await expect(page).toHaveURL(/\/account$/)
  await liveSignOut(page)
})

test("a user with an authenticator who picks the email code gets the factor selected and signs in with the mailed code", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "totp-email")
  const user = await liveUserFixtureCreate(page, { label: "totp-email", password })
  await liveTotpEnrollApi(context, user)
  await policyRequire(context, user.realmId, ["passkey", "totp", "email_otp"])

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, password)
  await expect(page).toHaveURL(/\/login\/mfa/)
  const mfa = liveMfaScreen(page)
  await mfa.expectFactors()
  await expect(totpFactor(page)).toBeVisible()

  // The user picks the email code although an authenticator is enrolled: the UI must select that factor
  // on the challenge before the code is sent.
  const factor = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith("/mfa/challenge/factor"))
  await mfa.chooseEmailCode()
  const sendCursor = e2eMailSinkCursorRead()
  if (!sendCursor.success) throw new Error(sendCursor.errorMessage)
  await mfa.sendCode()
  const selected = await factor
  expect(selected.status(), await selected.text()).toBeLessThan(300)
  expect(selected.request().postDataJSON()).toMatchObject({ factor: "email_otp" })

  const code = await e2eMailSinkCodeWait({ cursor: sendCursor.data, recipient: user.email })
  if (!code.success) throw new Error(code.errorMessage)
  await mfa.enterCode(code.data)
  await mfa.submit()
  await expect(page).toHaveURL(/\/account$/)
  await liveSignOut(page)
})

test("required MFA without any enrolled factor leads to authenticator setup after the password and the next sign-in asks for the code", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "totp-enroll")
  const user = await liveUserFixtureCreate(page, { label: "totp-enroll", password })
  // Email codes are not allowed, so the user has no permitted factor and must enroll one.
  await policyRequire(context, user.realmId, ["passkey", "totp"])

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, password)
  await expect(page).toHaveURL(/\/login\/mfa\/enroll/)
  await expect(page.getByRole("heading", { name: "Set up 2-step verification" })).toBeVisible()
  await page.getByRole("button", { name: /^Set up Authenticator app\b/ }).click()
  await expect(page.getByRole("heading", { name: "Set up an authenticator app" })).toBeVisible()

  // Start the setup, then reveal the setup key (the secret is only shown in the UI) and read it.
  await page.getByRole("button", { name: "Start authenticator setup", exact: true }).click()
  await page.getByRole("button", { name: "Show setup key", exact: true }).click()
  const secretText = page.locator("p.font-mono")
  await expect(secretText).toBeVisible()
  const secret = ((await secretText.textContent()) ?? "").replace(/\s+/g, "")
  expect(secret).toMatch(/^[A-Z2-7]{16,128}$/)

  const enrolled = liveTotpCodeCreate(secret)
  await page.getByLabel("Verification code", { exact: true }).fill(enrolled.code)
  await page.getByRole("button", { name: "Finish setup", exact: true }).click()
  await expect(page).toHaveURL(/\/account$/)
  await liveSignOut(page)

  // The authenticator is now an enrolled factor: the next sign-in asks for its code.
  await login.open()
  await login.signIn(user.userName, password)
  await expect(page).toHaveURL(/\/login\/mfa/)
  await expect(page).not.toHaveURL(/\/login\/mfa\/enroll/)
  await totpFactor(page).click()
  await totpCodeSubmit(page, liveTotpCodeCreate(secret, enrolled.step).code)
  await expect(page).toHaveURL(/\/account$/)
  await liveSignOut(page)
})

test("required MFA with only a factor the user cannot enroll shows the localized enrollment-required message", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "totp-unenrollable")
  const user = await liveUserFixtureCreate(page, { label: "totp-unenrollable", password })
  await policyRequire(context, user.realmId, ["passkey"])

  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, password)
  await expect(page.getByRole("alert")).toContainText(
    "Your organization requires 2-step verification, but no method you can use is available. Contact your administrator.",
  )
  await expect(page).toHaveURL(/\/login\/password/)
})
