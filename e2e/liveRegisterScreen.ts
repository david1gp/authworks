import { expect, type Page } from "@playwright/test"

type LiveRegisterInput = {
  readonly confirmPassword: string
  readonly displayName: string
  readonly email: string
  readonly password: string
  readonly userName: string
}

export function liveRegisterScreen(page: Page) {
  return {
    open: async () => page.goto("/login/register"),
    fill: async (input: LiveRegisterInput) => {
      await page.getByLabel("Full name", { exact: true }).fill(input.displayName)
      await page.getByLabel("Email address", { exact: true }).fill(input.email)
      await page.getByLabel("Username", { exact: true }).fill(input.userName)
      await page.getByLabel("New password", { exact: true }).fill(input.password)
      await page.getByLabel("Confirm password", { exact: true }).fill(input.confirmPassword)
    },
    submit: async () => page.getByRole("button", { name: "Create account", exact: true }).click(),
    expectCheckYourMail: async () => {
      await expect(page.getByRole("heading", { name: "Confirm your email address" })).toBeVisible()
    },
    expectValidation: async (message: string) => {
      await expect(page.getByRole("alert")).toContainText(message)
      await expect(page).toHaveURL(/\/login\/register$/)
    },
  }
}
