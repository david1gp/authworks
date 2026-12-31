import type { MessageKey } from "../../../ui/i18n/model/messageKeySchema.js"
import type { OrganizationRoleId } from "../../organizations/public/organizationRoleIdSchema.js"

const directoryRoleLabelKeys = {
  admin: "admin.users.directoryRoleAdmin",
  guest: "admin.users.directoryRoleGuest",
  member: "admin.users.directoryRoleMember",
  owner: "admin.users.directoryRoleOwner",
} as const satisfies Record<OrganizationRoleId, MessageKey>

export function directoryRoleLabelKeyGet(role: OrganizationRoleId): MessageKey {
  return ((directoryRoleLabelKeys as Record<string, MessageKey>)[role] ?? directoryRoleLabelKeys.member) as MessageKey
}
