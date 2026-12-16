import { expect, spyOn, test } from "bun:test"
import { serverApplicationCreate } from "../../../compositions/serverApplicationCreate.js"
import { emailDeliveryCallbacksCreate } from "./emailDeliveryCallbacksCreate.js"
import { mailDevelopmentConfigurationCreate } from "./mailDevelopmentConfigurationCreate.js"

test("development mail logs the verification recipient, subject and action link", async () => {
  let notify = () => {}
  const delivered = new Promise<void>((resolve) => {
    notify = resolve
  })
  const log = spyOn(console, "info").mockImplementation(() => {
    notify()
  })
  try {
    const callbacks = emailDeliveryCallbacksCreate({
      ...mailDevelopmentConfigurationCreate("http://localhost:3000"),
      publicOrigin: "http://localhost:3000",
    })
    callbacks.onVerificationToken({
      email: "test@example.com",
      realmId: "realm",
      token: "x".repeat(32),
      userId: "user",
    })
    await delivered
    expect(log).toHaveBeenCalledTimes(1)
    const [label, details] = log.mock.calls[0] ?? []
    expect(label).toBe("mail delivery disabled (dev)")
    expect(details).toMatchObject({ recipient: "test@example.com", subject: "Authworks signUpV1" })
    expect(JSON.stringify(details)).toContain("login/verify-email")
    expect(JSON.stringify(details)).toContain("x".repeat(32))
  } finally {
    log.mockRestore()
  }
})

test("production refuses to start without configured mail", () => {
  const result = serverApplicationCreate({ databasePath: ":memory:", production: true })
  expect(result.success).toBe(false)
  if (!result.success) expect(result.errorMessage).toContain("Production requires configured email delivery")
})
