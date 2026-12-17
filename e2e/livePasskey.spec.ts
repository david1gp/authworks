import { expect, type Locator, type Page } from "@playwright/test"
import { e2eTest as test } from "./harness/e2eTest.js"
import { liveDevSystemClientCreate } from "./liveDevSystemClientCreate.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveSignOut } from "./liveSignOut.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { type LiveVirtualAuthenticator, liveVirtualAuthenticatorAdd } from "./liveVirtualAuthenticator.js"
import { e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

// The WebAuthn rpId is the host of the public origin (login.localhost); Chromium treats *.localhost as a
// secure context, so the virtual authenticator works without any resolver override.

// The organization login policy is shared by every dev-org sign-in in the run. A test that changes it registers
// its restore here so it also runs when the test times out, before any other suite can sign in.
let policyRestore: (() => Promise<void>) | undefined

test.afterEach(async () => {
  const restore = policyRestore
  policyRestore = undefined
  if (restore !== undefined) await restore()
})

async function accountPanelOpen(region: Locator, buttonName: string): Promise<void> {
  const button = region.getByRole("button", { name: buttonName, exact: true })
  await expect(button).toBeVisible()
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click()
  await expect(button).toHaveAttribute("aria-expanded", "true")
}

/** Signs in with the password and registers one passkey from the account security page. */
async function passkeyEnroll(
  page: Page,
  authenticator: LiveVirtualAuthenticator,
  user: { readonly userName: string; readonly password: string },
): Promise<void> {
  const login = liveLoginScreen(page)
  await login.open()
  await login.signIn(user.userName, user.password)
  await expect(page).toHaveURL(/\/account$/)

  await page.goto("/account#security")
  const passkeys = page.locator("#security").getByRole("region", { name: "Passkeys", exact: true })
  await accountPanelOpen(passkeys, "Manage: Passkeys")
  const added = authenticator.nextCredentialAdded()
  const complete = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith("/passkeys/registration/complete"),
  )
  await passkeys.getByRole("button", { name: "Add passkey", exact: true }).click()
  await page
    .getByRole("dialog", { name: "Add passkey" })
    .getByRole("button", { name: "Add passkey", exact: true })
    .click()
  await added
  expect((await complete).status()).toBe(200)
  await expect(page.getByRole("dialog", { name: "Add passkey" })).toHaveCount(0)
  expect(await authenticator.credentialCount()).toBe(1)
  await accountPanelOpen(passkeys, "Manage: Passkeys")
  await expect(
    passkeys.getByRole("list", { name: "Passkeys", exact: true }).getByRole("listitem").filter({
      hasText: "Device-bound passkey",
    }),
  ).toBeVisible()
}

test("a signed-in user enrolls a passkey, signs out, and signs in passwordless with it", async ({ page }) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "passkey")
  const user = await liveUserFixtureCreate(page, { label: "passkey", password })
  const authenticator = await liveVirtualAuthenticatorAdd(page)
  try {
    await passkeyEnroll(page, authenticator, { password, userName: user.userName })
    await liveSignOut(page)

    await page.goto("/login/passkey?return_to=%2Faccount")
    const signCount = await authenticator.signCountMax()
    const asserted = authenticator.nextAssertion()
    const start = page.waitForResponse((response) =>
      new URL(response.url()).pathname.endsWith("/passkeys/authentication/start"),
    )
    await page.getByRole("button", { name: "Continue with passkey", exact: true }).click()
    const startBody = (await (await start).json()) as { readonly options: { readonly rpId?: string } }
    expect(startBody.options.rpId).toBe("login.localhost")
    await asserted
    await expect(page).toHaveURL(/\/account$/)
    expect(await authenticator.signCountMax()).toBeGreaterThan(signCount)

    // The session is a real one: the account page renders the member and the passkey, with no password asked.
    await page.reload()
    await expect(page).toHaveURL(/\/account$/)
    await page.goto("/account#profile")
    await expect(page.locator("#profile")).toContainText(user.userName)
    await liveSignOut(page)
  } finally {
    await authenticator.remove()
  }
})

test("a passkey is a selectable second factor next to email codes after the password", async ({ page }) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "passkey-mfa")
  const user = await liveUserFixtureCreate(page, { label: "passkey-mfa", password })
  const authenticator = await liveVirtualAuthenticatorAdd(page)
  const system = liveDevSystemClientCreate(context.baseUrl)
  const discovered = await context.api.discovery(context.organizationDomain)

  let failure: unknown
  try {
    // Enroll under the default policy first, then require a second factor for the shared dev organization.
    await passkeyEnroll(page, authenticator, { password, userName: user.userName })
    await liveSignOut(page)

    const original = await system.organizations.organizationLoginPolicyGet(user.realmId, discovered.organizationId)
    if (!original.success) throw new Error(original.errorMessage)
    policyRestore = async () => {
      // Restore the exact prior overrides (null means inherit) before any other suite signs in.
      const { allowedFactors, preferredFactorOrder, requiredMfa } = original.data.overrides
      const restored = await system.organizations.organizationLoginPolicySet(user.realmId, discovered.organizationId, {
        allowedFactors: allowedFactors ?? null,
        preferredFactorOrder: preferredFactorOrder ?? null,
        requiredMfa: requiredMfa ?? null,
      })
      if (!restored.success) throw new Error(restored.errorMessage)
    }
    const required = await system.organizations.organizationLoginPolicySet(user.realmId, discovered.organizationId, {
      allowedFactors: ["email_otp", "passkey"],
      preferredFactorOrder: ["email_otp", "passkey"],
      requiredMfa: true,
    })
    if (!required.success) throw new Error(required.errorMessage)

    const login = liveLoginScreen(page)
    await login.open()
    await login.signIn(user.userName, password)
    await expect(page).toHaveURL(/\/login\/mfa/)
    // Email code is listed but the user picks the passkey: the UI must select that factor on the challenge
    // before starting the ceremony.
    await expect(page.getByRole("button", { name: /^Email code\b/ })).toBeVisible()
    await page.getByRole("button", { name: /^Passkey\b/ }).click()
    await expect(page.getByRole("button", { name: "Verify with Passkey", exact: true })).toBeVisible()

    const factor = page.waitForResponse((response) =>
      new URL(response.url()).pathname.endsWith("/mfa/challenge/factor"),
    )
    const signCount = await authenticator.signCountMax()
    const asserted = authenticator.nextAssertion()
    const complete = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname.endsWith("/passkeys/mfa/login/complete"),
    )
    await page.getByRole("button", { name: "Verify with Passkey", exact: true }).click()
    const selected = await factor
    expect(selected.status(), await selected.text()).toBeLessThan(300)
    expect(selected.request().postDataJSON()).toMatchObject({ factor: "passkey" })
    await asserted
    expect((await complete).status()).toBe(200)
    await expect(page).toHaveURL(/\/account$/)
    expect(await authenticator.signCountMax()).toBeGreaterThan(signCount)
    await liveSignOut(page)
  } catch (error) {
    failure = error
  }
  await authenticator.remove().catch(() => undefined)
  if (failure !== undefined) throw failure
})

test("passkey sign-in with no matching credential on the authenticator shows a localized failure instead of hanging", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "passkey-missing")
  const user = await liveUserFixtureCreate(page, { label: "passkey-missing", password })
  const authenticator = await liveVirtualAuthenticatorAdd(page)
  try {
    await passkeyEnroll(page, authenticator, { password, userName: user.userName })
    await liveSignOut(page)
    // The user is on a device that does not hold their passkey.
    await authenticator.credentialsClear()

    await page.goto("/login/passkey?return_to=%2Faccount")
    await page.getByRole("button", { name: "Continue with passkey", exact: true }).click()
    await expect(page.getByRole("alert")).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole("alert")).toContainText(
      /Passkey sign-in (could not be completed|was canceled or timed out)\.|Passkey access was denied\./,
    )
    await expect(page).toHaveURL(/\/login\/passkey/)
    // Recoverable, not stuck: the retry action is offered again.
    await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeEnabled()
  } finally {
    await authenticator.remove()
  }
})
