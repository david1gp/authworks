import { authenticatedIconRegistry } from "../../../ui/authenticated/authenticatedIconRegistry.js"
import type { OrganizationRoleId } from "../../organizations/public/organizationRoleIdSchema.js"

export function directoryRoleIconGet(role: OrganizationRoleId | "all"): string {
  if (role === "all") return authenticatedIconRegistry.directoryRoleAll
  if (role === "owner") return authenticatedIconRegistry.directoryRoleOwner
  if (role === "admin") return authenticatedIconRegistry.directoryRoleAdmin
  if (role === "member") return authenticatedIconRegistry.directoryRoleMember
  return authenticatedIconRegistry.directoryRoleGuest
}
