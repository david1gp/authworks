import { expect, type Page } from "@playwright/test"

export function liveRecoveryResetScreen(page: Page) {
  return {
    openLink: async (link: string) => page.goto(link),
    setPassword: async (password: string, confirmPassword: string) => {
      await page.getByLabel("New password", { exact: true }).fill(password)
      await page.getByLabel("Confirm new password", { exact: true }).fill(confirmPassword)
    },
    submit: async () => page.getByRole("button", { name: "Set new password", exact: true }).click(),
    expectChoosePassword: async () => {
      await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible()
    },
    expectValidation: async (message: string) => {
      await expect(page.getByRole("alert")).toContainText(message)
      await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible()
    },
    expectInvalidLink: async (message: string) => {
      await expect(page.getByRole("alert")).toContainText(message)
      await expect(page.getByRole("heading", { name: "This reset link is no longer valid" })).toBeVisible()
    },
    expectComplete: async () => {
      await expect(page.getByRole("heading", { name: "Your password was changed" })).toBeVisible()
    },
  }
}
