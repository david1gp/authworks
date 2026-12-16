import { expect } from "../../harness/e2eExpect.js"
import { adminOrgOwnerSessionEnsure } from "./adminOrgOwnerSessionEnsure.js"
import type { AdminOrgOwnerSetup } from "./adminOrgOwnerSetupCreate.js"

/**
 * Checks the roles page: the member is counted on the Member row, the owner on the Owner
 * row, the project group lists both project roles, and the Member row links to the
 * filtered users list.
 */
export async function adminOrgOwnerRolesPageCheck(setup: AdminOrgOwnerSetup): Promise<void> {
  const page = setup.context.page
  await adminOrgOwnerSessionEnsure(setup)
  await page.goto("/admin/roles")
  await expect(page.getByRole("heading", { name: "Roles", exact: true })).toBeVisible()

  // Each organization role row links to the filtered users list and counts its members.
  const organizationRoles = page.getByRole("table", { name: "Organization roles" })
  const roleRow = (role: string) =>
    organizationRoles.getByRole("row").filter({ has: page.getByRole("cell", { name: role, exact: true }) })
  await expect(roleRow("Organization owner").getByRole("cell").last()).toHaveText("1")
  await expect(roleRow("Organization member").getByRole("cell").last()).toHaveText("1")

  const projectGroup = page.getByRole("region", { name: setup.projectName })
  await expect(projectGroup.getByRole("cell", { name: setup.roleKeyA })).toBeVisible()
  await expect(projectGroup.getByRole("cell", { name: setup.roleKeyB })).toBeVisible()

  await roleRow("Organization member").getByRole("link", { name: "Organization member", exact: true }).click()
  await page.waitForURL(/\/orgs\/[^/]+\/users\?role=member/, { timeout: 30_000 })
  await expect(page.getByText(setup.memberUserName).first()).toBeVisible()
}
