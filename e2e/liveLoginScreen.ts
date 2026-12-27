import { expect, type Page } from "@playwright/test"

export function liveLoginScreen(page: Page) {
  return {
    open: async () => page.goto("/login/password?return_to=%2Faccount"),
    signIn: async (identifier: string, password: string) => {
      await page.getByLabel("Full email address or username", { exact: true }).fill(identifier)
      await page.getByLabel("Password", { exact: true }).fill(password)
      await page.getByRole("button", { name: "Sign in", exact: true }).click()
    },
    expectInvalid: async () => {
      await expect(page.getByRole("alert")).toContainText(
        "Those sign-in details didn't work. Check your full email address or username and password, or reset your password.",
      )
      await expect(page).toHaveURL(/\/login\/password/)
    },
  }
}
