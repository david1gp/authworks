import type { OrganizationRoleId } from "../../organizations/public/organizationRoleIdSchema.js"
import type { DirectoryEntry } from "../public/directoryEntrySchema.js"

export function directoryOrganizationRolesGet(
  entry: DirectoryEntry,
  organizationId: string,
): readonly OrganizationRoleId[] {
  const roles: OrganizationRoleId[] = []
  for (const membership of entry.memberships) {
    if (membership.organizationId !== organizationId) continue
    for (const role of membership.roles) {
      if (!roles.includes(role)) roles.push(role)
    }
  }
  return roles
}
