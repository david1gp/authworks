import { expect, type Page } from "@playwright/test"

export function liveRecoveryRequestScreen(page: Page) {
  return {
    openFromSignIn: async () => {
      await page.goto("/login/password?return_to=%2Faccount")
      await page.getByRole("button", { name: "Forgot password?", exact: true }).click()
      await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible()
    },
    request: async (email: string) => {
      await page.getByLabel("Email address", { exact: true }).fill(email)
      await page.getByRole("button", { name: "Send reset link", exact: true }).click()
    },
    expectSent: async () => {
      await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible()
    },
  }
}
