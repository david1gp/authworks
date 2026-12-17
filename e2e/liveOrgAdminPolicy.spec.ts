import { expect } from "@playwright/test"
import * as v from "valibot"
import { organizationResponseSchema } from "../src/features/organizations/public/organizationResponseSchema.js"
import { e2eTest as test } from "./harness/e2eTest.js"
import { e2eTestEmailCreate } from "./harness/e2eTestEmailCreate.js"
import { e2eTestNameCreate } from "./harness/e2eTestNameCreate.js"
import { liveAccountPasswordScreen } from "./liveAccountPasswordScreen.js"
import { liveDevSystemClientCreate } from "./liveDevSystemClientCreate.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveOrgAdminSignIn } from "./liveOrgAdminSignIn.js"
import { liveOrgAdminUserScreen } from "./liveOrgAdminUserScreen.js"
import { liveOrganizationRegistrationPolicyApply } from "./liveOrganizationRegistrationPolicyApply.js"
import { liveRealmAdminMfaSessionCreate } from "./liveRealmAdminMfaSessionCreate.js"
import { liveRealmPasswordPolicyApply } from "./liveRealmPasswordPolicyApply.js"
import { liveRegisterScreen } from "./liveRegisterScreen.js"
import { liveTestUserNameCreate } from "./liveTestUserNameCreate.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { e2eWorkflowContextCreate, e2eWorkflowEntityRecord } from "./workflows/shared/e2eWorkflowContextCreate.js"

const errorBodySchema = v.looseObject({ error: v.optional(v.looseObject({ code: v.optional(v.string()) })) })

test("turning self-service registration off in the organization sign-in settings hides and refuses registration; turning it on restores it", async ({
  browser,
  baseURL,
  extraHTTPHeaders,
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const discovered = await context.api.discovery(context.organizationDomain)
  const userName = liveTestUserNameCreate(context.runId, "ui-register-off")
  const email = e2eTestEmailCreate(userName)
  const password = liveE2ePasswordCreate(context.runId, "ui-register-off")

  // Start from an explicit override so the final restore returns the exact prior policy.
  await liveOrganizationRegistrationPolicyApply(
    {
      allowRegistration: true,
      baseUrl: context.baseUrl,
      organizationId: discovered.organizationId,
      realmId: discovered.realmId,
    },
    async () => {
      const slug = await liveOrgAdminSignIn(page, {
        password: context.servicePassword,
        username: context.serviceUsername,
      })
      await page.goto(`/orgs/${slug}/configuration/sign-in`)
      const registration = page.locator("#configuration-policy-allowRegistration")
      await expect(registration).toBeChecked()

      const visitorContext = await browser.newContext({ baseURL, extraHTTPHeaders })
      const visitor = await visitorContext.newPage()
      await visitor.goto("/login")
      await expect(visitor.getByRole("button", { name: "Create an account", exact: true })).toBeVisible()

      // Off: the saved policy survives a reload and the hosted login stops offering registration.
      await registration.uncheck()
      await page.getByRole("button", { name: "Save", exact: true }).first().click()
      await expect(page.getByText("The login policy was saved.")).toBeVisible()
      await page.reload()
      await expect(page.locator("#configuration-policy-allowRegistration")).not.toBeChecked()

      await visitor.goto("/login")
      await expect(visitor.getByRole("heading", { name: "Choose a method", exact: true })).toBeVisible()
      await expect(visitor.getByRole("button", { name: "Create an account", exact: true })).toHaveCount(0)
      await visitor.goto("/login/register")
      await expect(visitor).not.toHaveURL(/\/login\/register$/)
      await expect(visitor.getByLabel("Full name", { exact: true })).toHaveCount(0)
      const refused = await visitor.request.post(`${context.baseUrl}/realms/${discovered.realmId}/password/register`, {
        data: {
          email,
          organizationId: discovered.organizationId,
          password,
          profile: { displayName: "Ui Register Off" },
          userName,
        },
        headers: { origin: context.baseUrl },
      })
      expect(refused.ok()).toBe(false)
      expect(v.parse(errorBodySchema, await refused.json()).error?.code).toBe("passwords.forbidden")

      // On again: the registration offer and the register form are back.
      await page.locator("#configuration-policy-allowRegistration").check()
      await page.getByRole("button", { name: "Save", exact: true }).first().click()
      await expect(page.getByText("The login policy was saved.")).toBeVisible()
      await visitor.goto("/login")
      await expect(visitor.getByRole("button", { name: "Create an account", exact: true })).toBeVisible()
      await visitor.goto("/login/register")
      await expect(visitor.getByLabel("Full name", { exact: true })).toBeVisible()
      await visitorContext.close()
    },
  )
})

test("a password-only administrator session is asked for a stronger sign-in before the realm password policy changes", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const discovered = await context.api.discovery(context.organizationDomain)
  const passwords = liveDevSystemClientCreate(context.baseUrl).passwords
  const before = await passwords.passwordPolicySystemGet(discovered.realmId)
  if (!before.success) throw new Error(before.errorMessage)

  await liveOrgAdminSignIn(page, { password: context.servicePassword, username: context.serviceUsername })
  await page.goto("/realm/login-policy?scope=realm")
  const minimumLengthInput = page.locator("#password-policy-minimum-length")
  await expect(minimumLengthInput).toBeVisible()
  await minimumLengthInput.fill(String(before.data.policy.minimumLength + 3))
  const policyForm = page.locator("form").filter({ has: minimumLengthInput })
  await policyForm.getByRole("button", { name: "Save", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Stronger sign-in required" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Sign in again", exact: true })).toBeVisible()

  const after = await passwords.passwordPolicySystemGet(discovered.realmId)
  if (!after.success) throw new Error(after.errorMessage)
  expect(after.data.policy).toEqual(before.data.policy)
})

test("password rules saved in the realm password policy form by a multi-factor administrator are enforced when an administrator sets a password, when a member changes it, and at registration", async ({
  baseURL,
  browser,
  extraHTTPHeaders,
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const discovered = await context.api.discovery(context.organizationDomain)
  const minimumLength = 16
  const oldPassword = liveE2ePasswordCreate(context.runId, "policy-target")
  const newPassword = `Live-${context.runId.slice(0, 6)}-complex-1!`
  const ruleMessage = `The password must contain at least ${minimumLength} characters.`

  // Restores the exact realm password policy afterwards, whatever the UI saved in between.
  await liveRealmPasswordPolicyApply(
    { baseUrl: context.baseUrl, overrides: {}, realmId: discovered.realmId },
    async () => {
      // A member created before the stricter policy exists; its password is held to the new rules afterwards.
      const target = await liveUserFixtureCreate(page, { label: "policy-target", password: oldPassword })
      const admin = await liveRealmAdminMfaSessionCreate(page, "policy-admin")
      try {
        await page.goto("/realm/login-policy?scope=realm")
        const minimumLengthInput = page.locator("#password-policy-minimum-length")
        await expect(minimumLengthInput).toBeVisible()
        await minimumLengthInput.fill(String(minimumLength))
        for (const rule of ["requireLowercase", "requireUppercase", "requireNumber", "requireSymbol"] as const) {
          await page.locator(`#password-policy-${rule}`).check()
        }
        const policyForm = page.locator("form").filter({ has: page.locator("#password-policy-minimum-length") })
        await policyForm.getByRole("button", { name: "Save", exact: true }).click()
        await expect(page.getByText("The password policy was saved.")).toBeVisible()

        // The saved rules are what the form shows after a reload.
        await page.reload()
        await expect(page.locator("#password-policy-minimum-length")).toHaveValue(String(minimumLength))
        await expect(page.locator("#password-policy-requireSymbol")).toBeChecked()

        // The administrator's set-password dialog is held to the saved rules too.
        await page.goto("/admin/users")
        await page.waitForURL(/\/orgs\/[^/]+\/users/, { timeout: 30_000 })
        const slug = new URL(page.url()).pathname.split("/")[2] ?? ""
        const adminScreen = liveOrgAdminUserScreen(page, slug)
        await adminScreen.open(target.userId)
        await adminScreen.setPasswordExpectRejected("Aa1!short", ["The password does not meet the password policy."])
        await adminScreen.setPassword(newPassword)
      } finally {
        await admin.policyRestore()
      }

      // The member's own change-password dialog enforces the same rules.
      const memberContext = await browser.newContext({ baseURL, extraHTTPHeaders })
      const member = await memberContext.newPage()
      await liveLoginScreen(member).open()
      await liveLoginScreen(member).signIn(target.userName, newPassword)
      await expect(member).toHaveURL(/\/account$/)
      const account = liveAccountPasswordScreen(member)
      await account.open()
      await account.fill({ currentPassword: newPassword, newPassword: "Aa1!short" })
      await account.submit()
      await expect(account.dialog.getByRole("alert")).toContainText(ruleMessage)
      await memberContext.close()

      // Anonymous visitors meet the rules in the register form and on the server.
      const register = liveRegisterScreen(page)
      await page.context().clearCookies()
      await register.open()
      const userName = liveTestUserNameCreate(context.runId, "ui-policy")
      const email = e2eTestEmailCreate(userName)
      const fill = (password: string) =>
        register.fill({ confirmPassword: password, displayName: "Ui Policy", email, password, userName })

      await fill("Aa1!short")
      await register.submit()
      await register.expectValidation(ruleMessage)
      await fill("live-lower-only-123456!")
      await register.submit()
      await register.expectValidation("The password must contain an uppercase letter.")

      const serverRefusal = await page.request.post(
        `${context.baseUrl}/realms/${discovered.realmId}/password/register`,
        {
          data: { email, password: "Aa1!short", profile: { displayName: "Ui Policy" }, userName },
          headers: { origin: context.baseUrl },
        },
      )
      expect(serverRefusal.ok()).toBe(false)
      expect(v.parse(errorBodySchema, await serverRefusal.json()).error?.code).toBe("passwords.invalid")

      await fill(newPassword)
      await register.submit()
      await register.expectCheckYourMail()
    },
  )
})

test("an administrator claims a domain for an organization in the console and it persists; removing it persists too", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const discovered = await context.api.discovery(context.organizationDomain)
  const service = await context.api.login(discovered.realmId, context.serviceUsername, context.servicePassword)
  const organizationName = e2eTestNameCreate(context.runId, `domains-${crypto.randomUUID().slice(0, 8)}`)
  const created = await context.api.authenticatedJson(
    service,
    "POST",
    `/realms/${encodeURIComponent(discovered.realmId)}/organizations`,
    { name: organizationName },
    organizationResponseSchema,
    "liveOrgAdminPolicy.organizationCreate",
  )
  e2eWorkflowEntityRecord(context.checkpointPath, {
    createdAt: new Date().toISOString(),
    id: created.organization.id,
    kind: "organization",
    name: organizationName,
  })
  const domain = `${context.runId}-${crypto.randomUUID().slice(0, 6)}.example.test`.toLowerCase()

  await liveOrgAdminSignIn(page, { password: context.servicePassword, username: context.serviceUsername })
  await page.goto(`/orgs/${created.organization.slug}/configuration/domains`)
  await expect(page.getByText("This organization has not claimed a domain yet.").first()).toBeVisible()

  await page.getByRole("button", { name: "Claim domain", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Domain", { exact: true }).fill(domain)
  await dialog.getByRole("button", { name: "Claim domain", exact: true }).click()
  const row = page.getByRole("row").filter({ hasText: domain })
  await expect(row).toBeVisible()
  await expect(row).toContainText("Awaiting verification")
  // The DNS verification record is shown once, right after the claim (only its hash is stored).
  await expect(row).toContainText("TXT")

  await page.reload()
  await expect(page.getByRole("row").filter({ hasText: domain })).toBeVisible()
  await expect(page.getByRole("row").filter({ hasText: domain })).toContainText("Awaiting verification")

  await page.getByRole("row").filter({ hasText: domain }).getByRole("button", { name: "Remove domain" }).click()
  const confirmation = page.getByRole("alertdialog")
  await confirmation.getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page.getByRole("row").filter({ hasText: domain })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole("row").filter({ hasText: domain })).toHaveCount(0)
})
