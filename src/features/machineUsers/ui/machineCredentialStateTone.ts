import type { AuthenticatedStatusTone } from "../../../ui/authenticated/authenticatedStatusTone.js"
import type { MachineCredentialState } from "./machineCredentialStateSelect.js"

const tones = { active: "success", expired: "warning", revoked: "danger" } as const satisfies Record<
  MachineCredentialState,
  AuthenticatedStatusTone
>

export function machineCredentialStateTone(state: MachineCredentialState): AuthenticatedStatusTone {
  return (tones as Record<string, AuthenticatedStatusTone>)[state] ?? "neutral"
}
