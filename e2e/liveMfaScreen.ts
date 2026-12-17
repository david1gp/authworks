import { expect, type Page } from "@playwright/test"

/** The second-factor step of a password sign-in, using the email one-time code factor. */
export function liveMfaScreen(page: Page) {
  return {
    expectFactors: async () => {
      await expect(emailCodeFactor()).toBeVisible()
    },
    chooseEmailCode: async () => {
      await emailCodeFactor().click()
      await expect(page.getByRole("button", { name: "Send code", exact: true })).toBeVisible()
    },
    sendCode: async () => {
      await page.getByRole("button", { name: "Send code", exact: true }).click()
      await expect(page.getByLabel("Verification code", { exact: true })).toBeVisible()
    },
    enterCode: async (code: string) => {
      await page.getByLabel("Verification code", { exact: true }).fill(code)
    },
    submit: async () => page.getByRole("button", { name: "Verify", exact: true }).click(),
    expectInvalidCode: async () => {
      await expect(page.getByRole("alert")).toContainText("The code is incorrect or has expired.")
      await expect(page.getByLabel("Verification code", { exact: true })).toBeVisible()
    },
  }

  // The factor button's accessible name includes its description, so match the label as a prefix.
  function emailCodeFactor() {
    return page.getByRole("button", { name: /^Email code\b/ })
  }
}
