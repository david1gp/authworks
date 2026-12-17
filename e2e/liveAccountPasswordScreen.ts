import { expect, type Page } from "@playwright/test"

type LiveAccountPasswordInput = {
  readonly confirmPassword?: string
  readonly currentPassword: string
  readonly newPassword: string
}

/** The signed-in account's Security > Password tile and its change-password dialog. */
export function liveAccountPasswordScreen(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Change password" })
  return {
    dialog,
    open: async () => {
      await page.goto("/account#security")
      await page
        .locator("#security")
        .getByRole("region", { name: "Password", exact: true })
        .getByRole("button", { name: "Change password", exact: true })
        .click()
      await expect(dialog).toBeVisible()
    },
    fill: async (input: LiveAccountPasswordInput) => {
      await dialog.getByLabel("Current password", { exact: true }).fill(input.currentPassword)
      await dialog.getByLabel("New password", { exact: true }).fill(input.newPassword)
      await dialog.getByLabel("Confirm new password", { exact: true }).fill(input.confirmPassword ?? input.newPassword)
    },
    submit: async () => dialog.getByRole("button", { name: "Change password", exact: true }).click(),
    expectChanged: async () => {
      await expect(dialog.getByText("Your password was changed.")).toBeVisible()
    },
    close: async () => {
      await page.keyboard.press("Escape")
      await expect(dialog).toHaveCount(0)
    },
  }
}
