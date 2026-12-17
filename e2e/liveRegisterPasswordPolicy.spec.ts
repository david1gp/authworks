import { expect } from "@playwright/test"
import { e2eTest as test } from "./harness/e2eTest.js"
import { e2eTestEmailCreate } from "./harness/e2eTestEmailCreate.js"
import { liveRealmPasswordPolicyApply } from "./liveRealmPasswordPolicyApply.js"
import { liveRegisterScreen } from "./liveRegisterScreen.js"
import { liveTestUserNameCreate } from "./liveTestUserNameCreate.js"
import { e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

const complexityCases = [
  {
    message: "The password must contain an uppercase letter.",
    name: "uppercase letter",
    password: "live-lower-only-123!",
  },
  {
    message: "The password must contain a lowercase letter.",
    name: "lowercase letter",
    password: "LIVE-UPPER-ONLY-123!",
  },
  { message: "The password must contain a number.", name: "number", password: "Live-no-digits-here!" },
  {
    message: "The password must contain a symbol (for example ! or -).",
    name: "symbol",
    password: "LiveNoSymbolsHere123",
  },
] as const

test("each realm password rule is rejected in the register form with a localized message and without a request; a compliant password registers", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const discovered = await context.api.discovery(context.organizationDomain)
  const minimumLength = 14
  const compliantPassword = `Live-${context.runId.slice(0, 6)}-complex-1!`

  await liveRealmPasswordPolicyApply(
    {
      baseUrl: context.baseUrl,
      overrides: {
        minimumLength,
        requireLowercase: true,
        requireNumber: true,
        requireSymbol: true,
        requireUppercase: true,
      },
      realmId: discovered.realmId,
    },
    async () => {
      const register = liveRegisterScreen(page)
      await register.open()
      const registerRequests: string[] = []
      page.on("request", (request) => {
        if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/password/register"))
          registerRequests.push(request.url())
      })
      const userName = liveTestUserNameCreate(context.runId, "complexity")
      const email = e2eTestEmailCreate(userName)
      const fill = (password: string) =>
        register.fill({ confirmPassword: password, displayName: "Live Complexity", email, password, userName })

      // Length uses the realm policy's own minimum, not a hard-coded one.
      await fill("Aa1!short")
      await register.submit()
      await register.expectValidation(`The password must contain at least ${minimumLength} characters.`)

      for (const rule of complexityCases) {
        await test.step(`missing ${rule.name}`, async () => {
          expect(rule.password.length).toBeGreaterThanOrEqual(minimumLength)
          await fill(rule.password)
          await register.submit()
          await register.expectValidation(rule.message)

          // The server enforces the same rule independently of the form.
          const response = await page.request.post(
            `${context.baseUrl}/realms/${discovered.realmId}/password/register`,
            {
              data: { email, password: rule.password, profile: { displayName: "Live Complexity" }, userName },
              headers: { origin: context.baseUrl },
            },
          )
          expect(response.ok()).toBe(false)
          const body = (await response.json()) as { error?: { code?: string } }
          expect(body.error?.code).toBe("passwords.invalid")
        })
      }
      expect(registerRequests).toEqual([])

      await fill(compliantPassword)
      await register.submit()
      await register.expectCheckYourMail()
      expect(registerRequests).toHaveLength(1)
    },
  )
})
