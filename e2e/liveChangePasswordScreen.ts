import { expect, type Page } from "@playwright/test"

type LiveChangePasswordInput = {
  readonly currentPassword: string
  readonly newPassword: string
}

/** The forced password change panel shown after a password sign-in that requires a new password. */
export function liveChangePasswordScreen(page: Page) {
  return {
    expectVisible: async () => {
      await expect(page.getByRole("heading", { name: "Change your password" })).toBeVisible()
    },
    fill: async (input: LiveChangePasswordInput) => {
      await page.getByLabel("Current password", { exact: true }).fill(input.currentPassword)
      await page.getByLabel("New password", { exact: true }).fill(input.newPassword)
      await page.getByLabel("Confirm new password", { exact: true }).fill(input.newPassword)
    },
    submit: async () => page.getByRole("button", { name: "Change password", exact: true }).click(),
    expectValidation: async (message: string) => {
      await expect(page.getByRole("alert")).toContainText(message)
      await expect(page.getByRole("heading", { name: "Change your password" })).toBeVisible()
    },
  }
}
