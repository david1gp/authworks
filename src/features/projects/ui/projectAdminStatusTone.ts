import type { AuthenticatedStatusTone } from "../../../ui/authenticated/authenticatedStatusTone.js"
import type { ProjectStatus } from "../public/projectStatusSchema.js"

const tones = { active: "success", inactive: "warning", removed: "danger" } as const satisfies Record<
  ProjectStatus,
  AuthenticatedStatusTone
>

export function projectAdminStatusTone(status: ProjectStatus): AuthenticatedStatusTone {
  return (tones as Record<string, AuthenticatedStatusTone>)[status] ?? "neutral"
}
