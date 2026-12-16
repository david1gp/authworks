import { expect, type Page } from "@playwright/test"

export function liveLoginScreen(page: Page) {
  return {
    open: async () => page.goto("/login/password?return_to=%2Faccount"),
    signIn: async (identifier: string, password: string) => {
      await page.getByLabel("Username or email", { exact: true }).fill(identifier)
      await page.getByLabel("Password", { exact: true }).fill(password)
      await page.getByRole("button", { name: "Sign in", exact: true }).click()
    },
    expectInvalid: async () => {
      await expect(page.getByRole("alert")).toContainText("Incorrect username or password.")
      await expect(page).toHaveURL(/\/login\/password/)
    },
  }
}
