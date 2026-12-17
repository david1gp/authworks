import { expect, type Page } from "@playwright/test"

/** Signs out through the account shell and the logout confirmation, as a user would. */
export async function liveSignOut(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Sign out" }).first().click()
  await expect(page).toHaveURL(/\/login\/logout/)
  await page.getByRole("button", { name: "Sign out", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Signed out" })).toBeVisible()
}
