import type { AuthenticatedChipTone } from "../../../ui/authenticated/authenticatedChipTone.js"
import type { UserState } from "../../users/public/userStateSchema.js"

const tones = {
  active: "success",
  deleted: "danger",
  inactive: "warning",
  initial: "neutral",
  locked: "danger",
  suspended: "warning",
} as const satisfies Record<UserState, AuthenticatedChipTone>

export function directoryAdminUserStatusTone(state: UserState): AuthenticatedChipTone {
  return (tones as Record<string, AuthenticatedChipTone>)[state] ?? "neutral"
}
