import { expect } from "../../harness/e2eExpect.js"
import { adminOrgOwnerSessionEnsure } from "./adminOrgOwnerSessionEnsure.js"
import type { AdminOrgOwnerSetup } from "./adminOrgOwnerSetupCreate.js"

export async function adminOrgOwnerActivityCheck(setup: AdminOrgOwnerSetup): Promise<void> {
  const page = setup.context.page
  await adminOrgOwnerSessionEnsure(setup)
  await page.goto("/account")
  const administration = page.getByRole("link", { name: "Administration", exact: true })
  await expect(administration).toBeVisible()
  await administration.click()
  const activity = page.getByRole("link", { name: "Activity", exact: true })
  await expect(activity).toBeVisible()
  await activity.click()
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/activity(?:[?#].*)?$/)
  await expect(page.getByRole("heading", { name: /^(Activity|Recent activity)$/i }).first()).toBeVisible()
  // The page header names its scope: an "Organization" eyebrow above the title and the organization name below.
  const main = page.getByRole("main")
  await expect(main.getByText("Organization", { exact: true }).first()).toBeVisible()
  await expect(main.getByText(setup.organizationName, { exact: true })).toBeVisible()
  await expect(
    page
      .getByRole("table", { name: "Activity" })
      .getByRole("cell", { name: "Organization membership updated" })
      .first(),
  ).toBeVisible()
}
