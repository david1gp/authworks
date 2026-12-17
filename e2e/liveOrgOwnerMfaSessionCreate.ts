import { expect, type Page } from "@playwright/test"
import { organizationSlugSuggest } from "../src/features/organizations/domain/organizationSlugSuggest.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveOrganizationMfaPolicyApply } from "./liveOrganizationMfaPolicyApply.js"
import { liveTotpCodeCreate } from "./liveTotpCodeCreate.js"
import { liveTotpEnrollApi } from "./liveTotpEnrollApi.js"
import { type E2eWorkflowContext, e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"
import { type E2eWorkflowSetup, e2eWorkflowSetupCreate } from "./workflows/shared/e2eWorkflowSetupCreate.js"

export type LiveOrgOwnerMfaSession = {
  readonly context: E2eWorkflowContext
  readonly organizationSlug: string
  readonly policyRestore: () => Promise<void>
  readonly setup: E2eWorkflowSetup
}

/**
 * Admin machine-user and credential mutations require a multi-factor session. Creates a fresh organization with
 * an owner and a member through the tenant API, enrolls an authenticator for the owner, requires a second factor
 * on the shared dev organization, signs the owner in through the hosted login (password, then authenticator code),
 * and switches the browser session to the test organization. Callers restore the shared login policy with
 * `policyRestore` (also when the test fails).
 */
export async function liveOrgOwnerMfaSessionCreate(page: Page, label: string): Promise<LiveOrgOwnerMfaSession> {
  const context = e2eWorkflowContextCreate(page)
  const ownerPassword = liveE2ePasswordCreate(context.runId, `${label}-owner`)
  const memberPassword = liveE2ePasswordCreate(context.runId, `${label}-member`)
  const setup = await e2eWorkflowSetupCreate(context, {
    keys: { project: label },
    memberPassword,
    ownerPassword,
  })
  const owner = {
    email: "",
    password: ownerPassword,
    realmId: setup.realmId,
    userId: setup.ownerUserId,
    userName: setup.ownerUserName,
  }
  const totp = await liveTotpEnrollApi(context, owner)
  const discovered = await context.api.discovery(context.organizationDomain)
  const policyRestore = await liveOrganizationMfaPolicyApply({
    allowedFactors: ["totp"],
    baseUrl: context.baseUrl,
    organizationId: discovered.organizationId,
    preferredFactorOrder: ["totp"],
    realmId: setup.realmId,
    requiredMfa: true,
  })
  try {
    const login = liveLoginScreen(page)
    await login.open()
    await login.signIn(setup.ownerUserName, ownerPassword)
    await expect(page).toHaveURL(/\/login\/mfa/)
    const factor = page.getByRole("button", { name: /^Authenticator app\b/ })
    if ((await factor.count()) > 0) await factor.click()
    await page.getByLabel("Verification code", { exact: true }).fill(liveTotpCodeCreate(totp.secret, totp.step).code)
    await page.getByRole("button", { name: "Verify", exact: true }).click()
    await page.waitForURL(/\/account$|\/orgs\//, { timeout: 30_000 })
    await organizationSwitch(page, setup)
  } catch (error) {
    await policyRestore().catch(() => undefined)
    throw error
  }
  return { context, organizationSlug: organizationSlugSuggest(setup.organizationName), policyRestore, setup }
}

/** Switches the signed-in browser session to the test organization through the shell's own endpoint. */
async function organizationSwitch(page: Page, setup: E2eWorkflowSetup): Promise<void> {
  const switched = await page.evaluate(
    async ({ organizationId, realmId }) => {
      const csrfResponse = await fetch(`/realms/${encodeURIComponent(realmId)}/sessions/csrf`, {
        credentials: "include",
      })
      const csrfBody = (await csrfResponse.json()) as { csrfToken?: string }
      if (typeof csrfBody.csrfToken !== "string") return { ok: false, status: csrfResponse.status }
      const response = await fetch(`/realms/${encodeURIComponent(realmId)}/me/organizations/switch`, {
        body: JSON.stringify({ organizationId }),
        credentials: "include",
        headers: {
          "content-type": "application/json",
          "x-authworks-browser-mode": "true",
          "x-csrf-token": csrfBody.csrfToken,
        },
        method: "POST",
      })
      return { ok: response.ok, status: response.status }
    },
    { organizationId: setup.organizationId, realmId: setup.realmId },
  )
  if (!switched.ok) throw new Error(`The organization switch to the test organization failed (${switched.status}).`)
}
