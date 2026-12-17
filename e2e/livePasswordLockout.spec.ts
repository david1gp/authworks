import { expect } from "@playwright/test"
import { e2eTest as test } from "./harness/e2eTest.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveRealmPasswordPolicyApply } from "./liveRealmPasswordPolicyApply.js"
import { liveSignOut } from "./liveSignOut.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

const maximumAttempts = 3

async function lockoutPolicyApply<T>(
  page: Parameters<typeof e2eWorkflowContextCreate>[0],
  body: () => Promise<T>,
): Promise<T> {
  const context = e2eWorkflowContextCreate(page)
  const discovered = await context.api.discovery(context.organizationDomain)
  return liveRealmPasswordPolicyApply(
    {
      baseUrl: context.baseUrl,
      overrides: { lockoutDurationMs: 15 * 60 * 1_000, maximumAttempts },
      realmId: discovered.realmId,
    },
    body,
  )
}

test("after the maximum number of wrong passwords the correct password is refused with the generic error", async ({
  page,
}) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const password = liveE2ePasswordCreate(runId, "lockout")
  const user = await liveUserFixtureCreate(page, { label: "lockout", password })

  await lockoutPolicyApply(page, async () => {
    const login = liveLoginScreen(page)
    await login.open()
    for (let attempt = 1; attempt <= maximumAttempts; attempt += 1) {
      await login.signIn(user.userName, `${password}-wrong-${attempt}`)
      await login.expectInvalid()
    }
    // Locked: the correct password gets the same message as a wrong one, and no session starts.
    await login.signIn(user.userName, password)
    await login.expectInvalid()
    await expect(page).not.toHaveURL(/\/account$/)
    await page.reload()
    await login.signIn(user.userName, password)
    await login.expectInvalid()
  })
})

test("failed attempts below the maximum do not lock the account, and a successful sign-in resets the count", async ({
  page,
}) => {
  const runId = e2eWorkflowContextCreate(page).runId
  const password = liveE2ePasswordCreate(runId, "lockout-reset")
  const user = await liveUserFixtureCreate(page, { label: "lockout-reset", password })

  await lockoutPolicyApply(page, async () => {
    const login = liveLoginScreen(page)
    for (let round = 1; round <= 2; round += 1) {
      await login.open()
      for (let attempt = 1; attempt < maximumAttempts; attempt += 1) {
        await login.signIn(user.userName, `${password}-wrong-${round}-${attempt}`)
        await login.expectInvalid()
      }
      await login.signIn(user.userName, password)
      await expect(page).toHaveURL(/\/account$/)
      await liveSignOut(page)
    }
  })
})

test("the unauthenticated password change endpoint locks the account after the maximum number of wrong current passwords", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "change-lockout")
  const newPassword = liveE2ePasswordCreate(context.runId, "change-lockout-new")
  const user = await liveUserFixtureCreate(page, { label: "change-lockout", password })
  const endpoint = `${context.baseUrl}/realms/${user.realmId}/users/${user.userId}/password`
  const change = async (currentPassword: string) => {
    const response = await page.request.post(endpoint, {
      data: { currentPassword, newPassword },
      headers: { origin: context.baseUrl },
    })
    const body = (await response.json().catch(() => ({}))) as { error?: { code?: string } }
    return { code: body.error?.code, ok: response.ok() }
  }

  await lockoutPolicyApply(page, async () => {
    for (let attempt = 1; attempt <= maximumAttempts; attempt += 1) {
      expect(await change(`${password}-wrong-${attempt}`)).toEqual({ code: "passwords.unauthorized", ok: false })
    }
    // Locked: the correct current password no longer changes the password...
    expect(await change(password)).toEqual({ code: "passwords.unauthorized", ok: false })
    // ...and the account cannot sign in with either password.
    const login = liveLoginScreen(page)
    await login.open()
    await login.signIn(user.userName, password)
    await login.expectInvalid()
    await login.signIn(user.userName, newPassword)
    await login.expectInvalid()
  })
})

test("a wrong current password below the maximum is refused without changing anything; the correct one still changes the password", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "change-below")
  const newPassword = liveE2ePasswordCreate(context.runId, "change-below-new")
  const user = await liveUserFixtureCreate(page, { label: "change-below", password })
  const endpoint = `${context.baseUrl}/realms/${user.realmId}/users/${user.userId}/password`
  const change = async (currentPassword: string) =>
    page.request.post(endpoint, { data: { currentPassword, newPassword }, headers: { origin: context.baseUrl } })

  await lockoutPolicyApply(page, async () => {
    for (let attempt = 1; attempt < maximumAttempts; attempt += 1) {
      expect((await change(`${password}-wrong-${attempt}`)).ok()).toBe(false)
    }
    expect((await change(password)).ok()).toBe(true)
    const login = liveLoginScreen(page)
    await login.open()
    await login.signIn(user.userName, password)
    await login.expectInvalid()
    await login.signIn(user.userName, newPassword)
    await expect(page).toHaveURL(/\/account$/)
  })
})
