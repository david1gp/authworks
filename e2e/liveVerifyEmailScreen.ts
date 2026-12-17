import { expect, type Page } from "@playwright/test"

export function liveVerifyEmailScreen(page: Page) {
  return {
    openLink: async (link: string) => page.goto(link),
    confirm: async () => page.getByRole("button", { name: "Confirm email address", exact: true }).click(),
    expectConfirmed: async () => {
      await expect(page.getByRole("heading", { name: "Email address confirmed" })).toBeVisible()
    },
    expectRejected: async (message: string) => {
      await expect(page.getByRole("alert")).toContainText(message)
      await expect(page.getByRole("heading", { name: "Verify your email address" })).toBeVisible()
    },
  }
}
