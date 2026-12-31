import type { AuthenticatedStatusTone } from "../../../ui/authenticated/authenticatedStatusTone.js"
import type { OrganizationStatus } from "../public/organizationStatusSchema.js"

const tones = { active: "success", inactive: "warning", removed: "danger" } as const satisfies Record<
  OrganizationStatus,
  AuthenticatedStatusTone
>

export function organizationAdminStatusTone(status: OrganizationStatus): AuthenticatedStatusTone {
  return (tones as Record<string, AuthenticatedStatusTone>)[status] ?? "neutral"
}
