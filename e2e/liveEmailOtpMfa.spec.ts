import { expect } from "@playwright/test"
import { e2eMailSinkCodeWait } from "./harness/e2eMailSinkCodeWait.js"
import { e2eMailSinkCursorRead } from "./harness/e2eMailSinkCursorRead.js"
import { e2eTest as test } from "./harness/e2eTest.js"
import { liveDevSystemClientCreate } from "./liveDevSystemClientCreate.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveMfaScreen } from "./liveMfaScreen.js"
import { liveSignOut } from "./liveSignOut.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

test("with email codes required as the second factor, a wrong code is refused and the mailed code signs the user in", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "mfa-email")
  const user = await liveUserFixtureCreate(page, { label: "mfa-email", password })
  const system = liveDevSystemClientCreate(context.baseUrl)
  const discovered = await context.api.discovery(context.organizationDomain)

  // The organization login policy is shared by every dev-org sign-in in this run, so the MFA
  // requirement is restored in `finally` before any other suite can sign in.
  const original = await system.organizations.organizationLoginPolicyGet(user.realmId, discovered.organizationId)
  if (!original.success) throw new Error(original.errorMessage)
  const required = await system.organizations.organizationLoginPolicySet(user.realmId, discovered.organizationId, {
    allowedFactors: ["email_otp"],
    preferredFactorOrder: ["email_otp"],
    requiredMfa: true,
  })
  if (!required.success) throw new Error(required.errorMessage)

  let failure: unknown
  try {
    const login = liveLoginScreen(page)
    await login.open()
    await login.signIn(user.userName, password)

    const mfa = liveMfaScreen(page)
    await mfa.expectFactors()
    await mfa.chooseEmailCode()
    const sendCursor = e2eMailSinkCursorRead()
    if (!sendCursor.success) throw new Error(sendCursor.errorMessage)
    await mfa.sendCode()

    const code = await e2eMailSinkCodeWait({ cursor: sendCursor.data, recipient: user.email })
    if (!code.success) throw new Error(code.errorMessage)
    const wrongCode = code.data === "000000" ? "000001" : "000000"
    await mfa.enterCode(wrongCode)
    await mfa.submit()
    await mfa.expectInvalidCode()

    await mfa.enterCode(code.data)
    await mfa.submit()
    await expect(page).toHaveURL(/\/account$/)
    await liveSignOut(page)
  } catch (error) {
    failure = error
  }
  // Restore the exact prior overrides (null means inherit), then surface the first failure.
  const { allowedFactors, preferredFactorOrder, requiredMfa } = original.data.overrides
  const restored = await system.organizations.organizationLoginPolicySet(user.realmId, discovered.organizationId, {
    allowedFactors: allowedFactors ?? null,
    preferredFactorOrder: preferredFactorOrder ?? null,
    requiredMfa: requiredMfa ?? null,
  })
  if (failure !== undefined) throw failure
  if (!restored.success) throw new Error(restored.errorMessage)
})
