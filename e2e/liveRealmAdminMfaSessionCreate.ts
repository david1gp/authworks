import { expect, type Page } from "@playwright/test"
import * as v from "valibot"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveOrganizationMfaPolicyApply } from "./liveOrganizationMfaPolicyApply.js"
import { liveTotpCodeCreate } from "./liveTotpCodeCreate.js"
import { liveTotpEnrollApi } from "./liveTotpEnrollApi.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

export type LiveRealmAdminMfaSession = {
  /** Puts the shared dev organization's login policy back; call it also when the test fails. */
  readonly policyRestore: () => Promise<void>
  readonly userName: string
}

/**
 * Realm security settings (such as the realm password policy) need a multi-factor session. Creates a dev-organization
 * member, makes it a realm administrator, enrolls an authenticator, requires a second factor on the shared dev
 * organization, and signs that user in through the hosted login (password, then authenticator code).
 */
export async function liveRealmAdminMfaSessionCreate(page: Page, label: string): Promise<LiveRealmAdminMfaSession> {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, label)
  const user = await liveUserFixtureCreate(page, { label, password })
  const service = await context.api.login(user.realmId, context.serviceUsername, context.servicePassword)
  await context.api.authenticatedJson(
    service,
    "POST",
    `/realms/${encodeURIComponent(user.realmId)}/administrators`,
    { userId: user.userId },
    v.looseObject({}),
    "liveRealmAdminMfaSessionCreate.grant",
  )
  const totp = await liveTotpEnrollApi(context, user)
  const discovered = await context.api.discovery(context.organizationDomain)
  const policyRestore = await liveOrganizationMfaPolicyApply({
    allowedFactors: ["totp"],
    baseUrl: context.baseUrl,
    organizationId: discovered.organizationId,
    preferredFactorOrder: ["totp"],
    realmId: user.realmId,
    requiredMfa: true,
  })
  try {
    const login = liveLoginScreen(page)
    await login.open()
    await login.signIn(user.userName, password)
    await expect(page).toHaveURL(/\/login\/mfa/)
    const factor = page.getByRole("button", { name: /^Authenticator app\b/ })
    if ((await factor.count()) > 0) await factor.click()
    await page.getByLabel("Verification code", { exact: true }).fill(liveTotpCodeCreate(totp.secret, totp.step).code)
    await page.getByRole("button", { name: "Verify", exact: true }).click()
    await page.waitForURL(/\/realm$|\/account$|\/orgs\//, { timeout: 30_000 })
  } catch (error) {
    await policyRestore().catch(() => undefined)
    throw error
  }
  return { policyRestore, userName: user.userName }
}
