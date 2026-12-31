import { authenticatedIconRegistry } from "../../../ui/authenticated/authenticatedIconRegistry.js"
import type { DirectoryAdminTab } from "./directoryAdminTabSchema.js"

export function directoryTabIconGet(tab: DirectoryAdminTab): string {
  if (tab === "teams") return authenticatedIconRegistry.directoryTabTeams
  if (tab === "service-accounts") return authenticatedIconRegistry.directoryTabServiceAccounts
  if (tab === "invitations") return authenticatedIconRegistry.directoryTabInvitations
  return authenticatedIconRegistry.directoryTabPeople
}
